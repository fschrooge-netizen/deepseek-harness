#!/usr/bin/env python3
"""Explicit native build, artifact verification, and fail-closed web launch preflight."""
import argparse, contextlib, fcntl, hashlib, json, os, shutil, stat, subprocess, sys, time
from pathlib import Path
from datetime import datetime, timezone

ROOT=Path(__file__).resolve().parent.parent
STATE=Path.home()/'.local/state/s2-deepseek'
OUT=STATE/'startup-acceptance'
RECEIPT=OUT/'verified-build.json'
GIT=Path.home()/'.local/opt/s2-git/usr'
ENV=dict(os.environ,CI='true')
if (GIT/'bin/git').is_file():
    ENV.update(PATH=str(GIT/'bin')+':'+ENV.get('PATH',os.defpath),GIT_EXEC_PATH=str(GIT/'lib/git-core'),GIT_TEMPLATE_DIR=str(GIT/'share/git-core/templates'))
NODE='/usr/bin/node'
PNPM='/usr/bin/pnpm'
INPUTS=['packages','apps','scripts','native','vendor','website','python','patches','benchmarks','s2-execution','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.json','tsconfig.base.json','tsconfig.host.json','tsconfig.client.json','tsdown.config.ts','vitest.config.ts','vitest.shared.ts','.npmrc','pnpmfile.cjs',':(top,glob)*.json',':(top,glob)*.ts',':(top,glob)*.yaml',':(top,glob)*.yml',':(top,glob)*.cjs',':(top,glob)*.mjs']
def stamp():return datetime.now(timezone.utc).isoformat()
def capture(args):return subprocess.check_output(args,cwd=ROOT,env=ENV,stderr=subprocess.DEVNULL)
def atomic(p,d):
    p.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(d,indent=2)+'\n');tmp.chmod(0o600);tmp.replace(p)
def paths_source():
    raw=capture(['git','ls-files','-z','--cached','--others','--exclude-standard','--',*INPUTS])
    out=set()
    for x in raw.split(b'\0'):
        if not x:continue
        p=ROOT/os.fsdecode(x)
        if '__pycache__' in p.parts or p.suffix=='.pyc':continue
        out.add(p)
    # Include launch contract, even though it lives outside the checkout.
    out.update([Path.home()/'.local/bin/s2-dsh',Path(NODE),Path(NODE).resolve(),Path(PNPM),Path(PNPM).resolve()])
    return sorted(out)
def paths_artifacts():
    result=set()
    directories=[ROOT/'apps/web/dist',*ROOT.glob('packages/*/*/lib'),*ROOT.glob('native/system/packages/*/lib'),ROOT/'native/system/packages/linux-x64/bin',*ROOT.glob('vendor/*/lib'),*ROOT.glob('apps/*/lib')]
    for directory in directories:
        for base,dirs,files in os.walk(directory,followlinks=False):
            for name in files:
                if not name.endswith('tsbuildinfo'):result.add(Path(base)/name)
            for name in dirs:
                p=Path(base)/name
                if p.is_symlink():result.add(p)
    for p in [ROOT/'.dsh-build/client-build-environment.json',ROOT/'node_modules/.pnpm/lock.yaml',ROOT/'node_modules/.bin/tsx',ROOT/'node_modules/.bin/tsc']:
        if not p.is_file():raise RuntimeError('Required artifact or dependency metadata missing: '+str(p.relative_to(ROOT)))
        result.add(p)
    if not (ROOT/'apps/web/dist/index.html').is_file() or not (ROOT/'native/system/packages/linux-x64/bin/glibc/system.node').is_file():raise RuntimeError('Required web/native artifact missing')
    return sorted(result)
def stat_identity(s):
    # Reading a newly built file changes atime on relatime filesystems; never compare atime.
    return (s.st_dev,s.st_ino,s.st_mode,s.st_size,s.st_mtime_ns,s.st_ctime_ns)
def identity(paths,content=False):
    h=hashlib.sha256();c=hashlib.sha256()
    for p in paths:
        name=os.fsencode(str(p))
        try:s=p.lstat()
        except FileNotFoundError:
            h.update(name+b'\0missing\0');c.update(name+b'\0missing\0');continue
        islink=stat.S_ISLNK(s.st_mode)
        link=os.fsencode(os.readlink(p)) if islink else b''
        h.update(name+b'\0'+str(stat_identity(s)).encode()+b'\0'+link+b'\0')
        if content:
            c.update(name+b'\0'+link+b'\0')
            if not islink:
                if not stat.S_ISREG(s.st_mode):raise RuntimeError('Unexpected source or artifact file type')
                c.update(str(s.st_size).encode()+b':')
                with p.open('rb') as f:
                    for block in iter(lambda:f.read(1024*1024),b''):c.update(block)
                if stat_identity(p.lstat())!=stat_identity(s):raise RuntimeError('File changed during verification')
    return {'count':len(paths),'identity':h.hexdigest(),**({'sha256':c.hexdigest()} if content else {})}
def verify_client():
    raw=capture([NODE,'--import','tsx/esm','--input-type=module','-e','import {readClientBuildRecord} from "./scripts/client-build-environment.ts";let r=readClientBuildRecord(process.cwd());console.log(JSON.stringify(r.artifacts));'])
    r=json.loads(raw);assert r['fileCount']>0 and len(r['sha256'])==64
    return r
def lock(stack,p,shared=False):
    p.parent.mkdir(parents=True,exist_ok=True)
    f=stack.enter_context(p.open('a'));fcntl.flock(f,(fcntl.LOCK_SH if shared else fcntl.LOCK_EX)|fcntl.LOCK_NB)
def toolchain():
    return {'node':capture([NODE,'--version']).decode().strip(),'pnpm':capture([PNPM,'--version']).decode().strip(),'revision':capture(['git','rev-parse','HEAD']).decode().strip()}
def preflight():
    start=time.monotonic()
    with contextlib.ExitStack() as stack:
        lock(stack,STATE/'regression/full-regression.lock',True)
        r=json.loads(RECEIPT.read_text())
        if r.get('schema')!=1 or r.get('state')!='verified' or any(x.get('exit')!=0 for x in r.get('steps',[])) or len(r.get('steps',[]))!=4 or [x.get('name') for x in r['steps']]!=['store-guard','frozen-install','artifacts','aggregate-checks']:raise RuntimeError('No successful current build receipt')
        if capture(['git','rev-parse','HEAD']).decode().strip()!=r['toolchain']['revision']:raise RuntimeError('Source revision changed')
        for key,paths in [('source',paths_source()),('artifacts',paths_artifacts())]:
            actual=identity(paths)
            expected=r[key]
            if actual['count']!=expected['count'] or actual['identity']!=expected['identity']:
                full=identity(paths,True)
                if full['count']!=expected['count'] or full['sha256']!=expected['sha256']:raise RuntimeError(key+' changed; explicit maintenance build required')
                # Conservative: even identical bytes with changed identity need explicit verification.
                raise RuntimeError(key+' file identity changed; explicit maintenance build required')
        return {'state':'verified','seconds':round(time.monotonic()-start,3),'sourceFiles':r['source']['count'],'artifactFiles':r['artifacts']['count']}
def execute(args,log):
    start=time.monotonic()
    with log.open('wb') as f:
        rc=subprocess.run(args,cwd=ROOT,env=ENV,stdout=f,stderr=subprocess.STDOUT,umask=0o022).returncode
    return {'exit':rc,'seconds':round(time.monotonic()-start,3),'log':str(log)}
def build(run,local_only=False):
    OUT.mkdir(mode=0o700,parents=True,exist_ok=True)
    dest=OUT/run;dest.mkdir(mode=0o700,exist_ok=False)
    with contextlib.ExitStack() as stack:
        lock(stack,STATE/'headless.lock')
        lock(stack,STATE/'regression/full-regression.lock')
        if (ROOT/'.s2-captain-worker-approved').exists():raise RuntimeError('Release hold required for candidate build')
        if any(subprocess.run(['systemctl','--user','is-active','--quiet',service]).returncode==0 for service in ('s2-deepseek-web.service','s2-deepseek-local-web.service')):raise RuntimeError('Web service active; stop it before building')
        if shutil.disk_usage(ROOT).free<10*1024**3:raise RuntimeError('Insufficient free disk space')
        result={'schema':1,'state':'building','started':stamp(),'run':run,'steps':[],'releaseApproval':False,'scope':'local-artifacts' if local_only else 'complete'}
        atomic(RECEIPT,result)
        try:
            result['toolchain']=toolchain()
            result['source']=identity(paths_source(),True)
            for name,args in [('store-guard',[str(Path.home()/'.local/bin/s2-pnpm-guard')]),('frozen-install',[PNPM,'install','--frozen-lockfile','--offline']),('artifacts',[PNPM,'run','build:artifacts','--serial'])]:
                print('START',name,flush=True)
                step=execute(args,dest/(name+'.log'));step['name']=name;result['steps'].append(step);atomic(RECEIPT,result)
                print(name,step['exit'],step['seconds'],flush=True)
                if step['exit']:raise RuntimeError(name+' failed')
            result['client']=verify_client()
            final=identity(paths_source(),True)
            if final['sha256']!=result['source']['sha256'] or final['count']!=result['source']['count']:raise RuntimeError('Source changed during artifact build')
            result['source']=final
            result['artifacts']=identity(paths_artifacts(),True)
            result['artifactCheckpointAt']=stamp()
            atomic(dest/'artifact-checkpoint.json',result)
            atomic(RECEIPT,result)
            print('ARTIFACT CHECKPOINT',result['artifacts']['count'],'files',flush=True)
            if local_only:
                result['state']='local-ready'
                print('LOCAL TEST BUILD READY; aggregate and release acceptance not granted',flush=True)
                return 0
            print('START aggregate-checks',flush=True)
            step=execute([PNPM,'run','build:check','--serial'],dest/'aggregate-checks.log');step['name']='aggregate-checks';result['steps'].append(step);atomic(RECEIPT,result)
            print('aggregate-checks',step['exit'],step['seconds'],flush=True)
            if step['exit']:raise RuntimeError('Aggregate checks failed; artifact checkpoint retained')
            if identity(paths_source(),True)!=result['source']:raise RuntimeError('Source identity changed during aggregate checks')
            if identity(paths_artifacts(),True)!=result['artifacts']:raise RuntimeError('Artifacts changed during aggregate checks')
            if verify_client()!=result['client']:raise RuntimeError('Client artifact record changed')
            result['state']='verified'
            print('Verified',result['source']['count'],'source files,',result['artifacts']['count'],'artifacts',flush=True)
            return 0
        except BaseException as e:
            result['state']='failed';result['reason']=str(e)[:200];raise
        finally:
            result['finished']=stamp();atomic(RECEIPT,result);atomic(dest/'receipt.json',result)
def main():
    os.umask(0o077)
    a=argparse.ArgumentParser();a.add_argument('mode',choices=['build','local-build','check']);a.add_argument('--run-id',default=datetime.now(timezone.utc).strftime('build-%Y%m%d-%H%M%S'))
    args=a.parse_args()
    import re
    if not re.fullmatch('[A-Za-z0-9_-]{1,100}',args.run_id):a.error('Invalid run ID')
    try:
        if args.mode=='check':print(json.dumps(preflight()));return 0
        return build(args.run_id,local_only=args.mode=='local-build')
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError,AssertionError,KeyError) as e:
        print('BUILD NOT VERIFIED: '+str(e)[:200]+'; run python3 s2-execution/build-runtime.py build explicitly',file=sys.stderr);return 78
if __name__=='__main__':sys.exit(main())
