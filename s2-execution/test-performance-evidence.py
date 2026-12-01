import importlib.util
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
spec=importlib.util.spec_from_file_location("perf",Path(__file__).with_name("performance-evidence.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
SHA="a"*40
class Evidence(unittest.TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.path=self.root/("ilmun-noor-"+SHA[:8]+"-fixture")/"RELEASE-RESULT.json"
        self.path.parent.mkdir()
        self.data=dict(project="ilmun-noor",commit=SHA,status="VERIFIED",verified_at="2026-11-30T13:09:03+00:00",new_tag="sha-"+SHA,new_digest="sha256:"+"b"*64,deployment_id="fixture1234",image_source="local-reuse")
    def read(self):
        self.path.write_text(json.dumps(self.data));return m.release_evidence(self.path,self.root,"ilmun-noor",SHA)
    def test_timestamp_and_scope(self):
        r=self.read();self.assertEqual(r["originalVerifiedAt"],self.data["verified_at"]);self.assertEqual(r["deployment"],"VERIFIED")
        self.assertEqual(r["functionalVerification"],"NOT_ESTABLISHED");self.assertEqual(r["projectCompletion"],"NOT_ESTABLISHED")
    def test_blocked(self):
        self.data["status"]="BLOCKED";self.assertEqual(self.read()["deployment"],"NOT_VERIFIED")
    def test_wrong_digest(self):
        self.data["new_digest"]="wrong";self.assertRaises(ValueError,self.read)
    def test_wrong_commit(self):
        self.data["commit"]="c"*40;self.assertRaises(ValueError,self.read)
    def test_wrong_timestamp(self):
        self.data["verified_at"]="2026-11-30T13:09:03";self.assertRaises(ValueError,self.read)
    def test_bad_tag(self):
        self.data["new_tag"]="latest";self.assertRaises(ValueError,self.read)
    def test_preflight_missing(self):
        self.assertEqual(m.preflight("ilmun-noor",SHA,home=self.root)["status"],"BLOCKED")
    def test_child_env_and_blockers(self):
        d=self.root/".config/s2/deploy/docker";d.mkdir(parents=True)
        for f in (".s2-native-enrolled","config.json"):(d/f).touch()
        e=self.root/".local/bin/s2-deploy";e.parent.mkdir(parents=True);e.touch()
        original=os.environ.get("DOCKER_CONFIG")
        def runner(args,**kw):
            self.assertEqual(kw["env"]["DOCKER_CONFIG"],str(d));self.assertEqual(args[-1],"--plan")
            return SimpleNamespace(returncode=0,stdout=json.dumps(dict(project="ilmun-noor",commit=SHA,mode="plan",execution_blockers=["fixture secret"],production_status="running:healthy")),stderr="fixture secret")
        r=m.preflight("ilmun-noor",SHA,home=self.root,runner=runner)
        self.assertEqual(r["status"],"BLOCKED");self.assertEqual(r["blockerCount"],1);self.assertNotIn("fixture secret",json.dumps(r));self.assertEqual(os.environ.get("DOCKER_CONFIG"),original)
    def test_baseline(self):
        self.assertEqual(m.BASELINE["durationSeconds"],3*3600+37*60+57)
if __name__=="__main__":unittest.main()
