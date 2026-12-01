import contextlib, importlib.util, json, os, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('build_runtime',ROOT/'s2-execution/build-runtime.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Contract(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='s2-build-contract-')
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.source=self.root/'source.ts';self.source.write_text('export const n=1;\n')
        self.artifact=self.root/'compiled.js';self.artifact.write_text('export const n=1;\n')
        self.receipt=self.root/'verified-build.json'
        self.state=self.root/'state'
        self.stack=contextlib.ExitStack();self.addCleanup(self.stack.close)
        for key,value in [('STATE',self.state),('RECEIPT',self.receipt),('paths_source',lambda:[self.source]),('paths_artifacts',lambda:[self.artifact] if self.artifact.exists() else []),('capture',lambda args:b'abc123\n')]:
            self.stack.enter_context(patch.object(m,key,value))
        self.good={'schema':1,'state':'verified','steps':[{'name':n,'exit':0} for n in ('store-guard','frozen-install','artifacts','aggregate-checks')],'toolchain':{'revision':'abc123'},'source':m.identity([self.source],True),'artifacts':m.identity([self.artifact],True)}
        m.atomic(self.receipt,self.good)
    def test_good(self):self.assertEqual(m.preflight()['state'],'verified')
    def test_missing(self):
        self.receipt.unlink()
        with self.assertRaises(OSError):m.preflight()
    def test_malformed(self):
        self.receipt.write_text('{')
        with self.assertRaises(ValueError):m.preflight()
    def test_failed(self):
        self.good['state']='failed';m.atomic(self.receipt,self.good)
        with self.assertRaises(RuntimeError):m.preflight()
    def test_incomplete(self):
        self.good['steps']=self.good['steps'][:2];m.atomic(self.receipt,self.good)
        with self.assertRaises(RuntimeError):m.preflight()
    def test_source_change(self):
        self.source.write_text('export const n=2;\n')
        with self.assertRaisesRegex(RuntimeError,'source changed'):m.preflight()
    def test_artifact_change(self):
        s=self.artifact.stat();self.artifact.write_text('export const n=2;\n');os.utime(self.artifact,ns=(s.st_atime_ns,s.st_mtime_ns))
        with self.assertRaisesRegex(RuntimeError,'artifacts changed'):m.preflight()
    def test_artifact_missing(self):
        self.artifact.unlink()
        with self.assertRaises(RuntimeError):m.preflight()
    def test_identity_change(self):
        s=self.source.stat();os.utime(self.source,ns=(s.st_atime_ns,s.st_mtime_ns+1000000000))
        with self.assertRaisesRegex(RuntimeError,'file identity changed'):m.preflight()
    def test_busy(self):
        with contextlib.ExitStack() as stack:
            m.lock(stack,self.state/'regression/full-regression.lock')
            with self.assertRaises(BlockingIOError):m.preflight()
    def test_access_time_does_not_invalidate(self):
        s=self.artifact.stat();os.utime(self.artifact,ns=(s.st_atime_ns,s.st_mtime_ns))
        a=m.stat_identity(self.artifact.stat())
        # stat identity intentionally ignores access time; ordinary reads must not cause rebuilds.
        from types import SimpleNamespace
        st=self.artifact.stat();v=SimpleNamespace(**{k:getattr(st,k) for k in ('st_dev','st_ino','st_mode','st_size','st_mtime_ns','st_ctime_ns')},st_atime_ns=st.st_atime_ns+1)
        self.assertEqual(a,m.stat_identity(v))
    def test_revision(self):
        self.good['toolchain']['revision']='old';m.atomic(self.receipt,self.good)
        with self.assertRaisesRegex(RuntimeError,'revision changed'):m.preflight()
class LocalBuildContract(unittest.TestCase):
    def test_local_artifacts_do_not_grant_full_acceptance(self):
        with tempfile.TemporaryDirectory(prefix='s2-local-build-test-') as tmp, contextlib.ExitStack() as stack:
            root=Path(tmp);state=root/'state';out=state/'startup-acceptance';receipt=out/'verified-build.json'
            src=root/'source.ts';src.write_text('export const x=1')
            art=root/'artifact.js';art.write_text('export const x=1')
            commands=[]
            def execute(args,log):
                commands.append(args);return {'exit':0,'seconds':0,'log':str(log)}
            for key,value in [('ROOT',root),('STATE',state),('OUT',out),('RECEIPT',receipt),('paths_source',lambda:[src]),('paths_artifacts',lambda:[art]),('toolchain',lambda:{'revision':'fixture'}),('verify_client',lambda:{'fileCount':1,'sha256':'a'*64}),('execute',execute)]:
                stack.enter_context(patch.object(m,key,value))
            from types import SimpleNamespace
            stack.enter_context(patch.object(m.subprocess,'run',lambda *a,**k:SimpleNamespace(returncode=3)))
            stack.enter_context(patch.object(m.shutil,'disk_usage',lambda *a:SimpleNamespace(free=20*1024**3)))
            self.assertEqual(m.build('local-fixture',local_only=True),0)
            j=json.loads(receipt.read_text())
            self.assertEqual(j['state'],'local-ready')
            self.assertFalse(j['releaseApproval'])
            self.assertEqual(j['scope'],'local-artifacts')
            self.assertEqual([x['name'] for x in j['steps']],['store-guard','frozen-install','artifacts'])
            self.assertTrue((out/'local-fixture/artifact-checkpoint.json').exists())
            self.assertFalse(any('build:check' in a for a in commands))
            self.assertFalse((root/'.s2-captain-worker-approved').exists())
            with self.assertRaisesRegex(RuntimeError,'No successful current build receipt'):m.preflight()
if __name__=='__main__':unittest.main(verbosity=2)
