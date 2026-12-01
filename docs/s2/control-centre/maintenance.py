#!/usr/bin/env python3
"""Fixed maintenance commands only; never merge, promote, deploy or expose credentials."""
import os,sys,json,fcntl,subprocess,importlib.util
from pathlib import Path
from datetime import datetime,timezone
from contextlib import ExitStack
ROOT=Path(__file__).resolve().parents[3]
STATE=Path.home()/'.local/state/s2-deepseek'
STORE=STATE/'control-centre'
os.umask(0o077)
name,run=sys.argv[1:]
assert name in {'fetch','build','localBuild','full','repair','benchmark','pluginScan'} and run.startswith('dashboard-') and '/' not in run
def now():return datetime.now(timezone.utc).isoformat()
def acquire(stack,path):
    f=stack.enter_context(path.open('a'));fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
def execute(args,env=None):return subprocess.run(args,cwd=ROOT,env=env,umask=0o022).returncode
def write(data):
    p=STORE/'candidate-build.json';t=p.with_suffix('.tmp');t.write_text(json.dumps(data,indent=2)+'\n');t.replace(p)
def main():
    if name=='build':return execute(['/usr/bin/python3',str(ROOT/'s2-execution/build-runtime.py'),'build','--run-id',run])
    if name=='localBuild':
        rc=execute(['/usr/bin/python3',str(ROOT/'s2-execution/build-runtime.py'),'local-build','--run-id',run])
        if rc:return rc
        # Build locks are released before starting the preview. The preview acquires
        # its own shared maintenance lock; no approval marker is ever created.
        return execute(['systemctl','--user','start','s2-deepseek-local-web.service'])
    if name=='pluginScan':
        with ExitStack() as stack:
            f=stack.enter_context((STATE/'regression/full-regression.lock').open('a'))
            fcntl.flock(f,fcntl.LOCK_SH|fcntl.LOCK_NB)
            return execute(['/usr/bin/node','--import','tsx/esm',str(ROOT/'docs/s2/control-centre/plugin-catalog.mjs')])
    with ExitStack() as stack:
        acquire(stack,STATE/'headless.lock')
        if subprocess.run(['systemctl','--user','is-active','--quiet','s2-deepseek-web.service']).returncode==0:
            raise RuntimeError('Web service active; maintenance refused')
        if name in {'fetch','build'}:acquire(stack,STATE/'regression/full-regression.lock')
        if name=='benchmark':
            f=stack.enter_context((STATE/'regression/full-regression.lock').open('a'));fcntl.flock(f,fcntl.LOCK_SH|fcntl.LOCK_NB)
            return execute(['/usr/bin/node',str(ROOT/'docs/s2/control-centre/benchmark-startup.mjs')])
        if name=='fetch':return execute(['bash',str(ROOT/'docs/s2/upstream-check.sh'),'--fetch'])
        if name in {'full','repair','build'} and (ROOT/'.s2-captain-worker-approved').exists():raise RuntimeError('Maintenance requires release hold')
        if name=='full':return execute(['/usr/bin/python3',str(ROOT/'s2-execution/run-unit-regression.py'),'--run-id',run])
        if name=='repair':return execute(['/usr/bin/python3',str(ROOT/'s2-execution/rerun-failed-regression.py'),'--from-run','20261128-full-01','--run-id',run])
        raise RuntimeError('Unknown maintenance action')

if __name__=='__main__':
    try:sys.exit(main())
    except (OSError,RuntimeError) as e:
        print(type(e).__name__+': maintenance refused or failed',file=sys.stderr);sys.exit(1)
