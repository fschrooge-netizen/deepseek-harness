#!/usr/bin/env python3
"""Authenticated loopback-only operational dashboard; no arbitrary commands."""
import os, re, json, time, secrets, subprocess, threading, fcntl, uuid, hashlib
from pathlib import Path
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from collections import Counter
import captain_view

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
STATE=Path.home()/'.local/state/s2-deepseek'
STORE=STATE/'control-centre'
os.umask(0o077)
STORE.mkdir(mode=0o700,parents=True,exist_ok=True)
HOST='127.0.0.1'; PORT=3081; ORIGIN=f'http://{HOST}:{PORT}'
TOKEN=secrets.token_urlsafe(32)
RELEASE=ROOT/'.s2-captain-worker-approved'
SERVICES={'web':'s2-deepseek-web.service','localWeb':'s2-deepseek-local-web.service','worker':'s2-captain-dsh-worker.service','gateway':'s2-ai-gateway.service','memory':'s2-hindsight-tunnel.service','routeRefresh':'s2-dsh-free-route-refresh.timer'}
GIT=Path.home()/'.local/opt/s2-git/usr'
ENV=dict(os.environ)
if (GIT/'bin/git').is_file():
    ENV.update(PATH=f'{GIT}/bin:'+ENV.get('PATH',os.defpath),GIT_EXEC_PATH=str(GIT/'lib/git-core'),GIT_TEMPLATE_DIR=str(GIT/'share/git-core/templates'))
LOCK=threading.RLock()
JOB=None
LAST=STORE/'last-action.json'
CACHE=(0,None)
def stamp():return datetime.now(timezone.utc).isoformat()
def read_json(p):
    try:return json.loads(p.read_text())
    except (OSError,ValueError):return {}
def save(p,data):
    tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(data,indent=2)+'\n');tmp.replace(p)
def command(args,timeout=8):
    try:
        p=subprocess.run(args,cwd=ROOT,env=ENV,capture_output=True,text=True,timeout=timeout)
        return p.returncode,p.stdout.strip()
    except (OSError,subprocess.TimeoutExpired):return 124,''
def busy(p,shared=False):
    try:
        with p.open('a') as f:
            fcntl.flock(f,(fcntl.LOCK_SH if shared else fcntl.LOCK_EX)|fcntl.LOCK_NB)
            return False
    except (OSError,BlockingIOError):return True
def locks():return {'regression':busy(STATE/'regression/full-regression.lock'),'headless':busy(STATE/'headless.lock')}
def active_service(key):return command(['systemctl','--user','is-active',SERVICES[key]],3)[1] or 'unknown'
def git(*args):return command(['git',*args])[1]
def plan():
    details=(ROOT/'docs/s2/REQUIREMENT-EXECUTION-PLANS.md').read_text()
    parts=re.split(r'^## (DSH-\d{3}) · ',details,flags=re.M)
    byid={parts[i]:parts[i+1].split('\n',1)[1].split('\n## DSH-003 detailed implementation',1)[0].strip() for i in range(1,len(parts),2)}
    if '## DSH-003 detailed implementation' in details:
        byid['DSH-003']+='\n\n## Detailed implementation'+details.split('## DSH-003 detailed implementation',1)[1]
    rows=[]; usability={}
    for line in (ROOT/'docs/s2/MASTER-PLAN.md').read_text().splitlines():
        if line.startswith('| USE-'):
            cells=[x.strip() for x in line.strip('|').split('|')]
            if len(cells)!=5 or cells[1] not in ('READY','USABLE','RESTRICTED','NOT READY') or not all(cells):raise ValueError('invalid usability row')
            k,u,w,l,a=cells;k=k.replace('USE-','DSH-',1)
            if k in usability:raise ValueError('duplicate usability ID')
            usability[k]=dict(usability=u,what_works=w,limitations=l,workaround=a)
        if line.startswith('| DSH-'):
            cells=[x.strip() for x in line.strip('|').split('|')]
            if len(cells)!=4:raise ValueError('invalid plan row')
            k,t,s,e=cells;rows.append(dict(id=k,title=t,status=s,evidence=e,plan=byid.get(k,'')))
    if [r['id'] for r in rows]!=[f'DSH-{i:03}' for i in range(1,44)] or not all(r['plan'] for r in rows):
        raise ValueError('plan inventory mismatch')
    if set(usability)!={r["id"] for r in rows}:raise ValueError("usability inventory mismatch")
    for row in rows:row.update(usability[row["id"]])
    return rows
def receipts():
    out=[]
    for p in sorted((STATE/'regression').glob('*/receipt.json'),key=lambda q:q.stat().st_mtime,reverse=True)[:8]:
        j=read_json(p);lanes=[]
        for name,v in j.get('lanes',{}).items():
            if isinstance(v,dict):lanes.append(dict(name=name,**{k:v.get(k) for k in ['state','expected_files','reported_files','passed','failed','skipped','seconds','exit']}))
        out.append(dict(id=p.parent.name,state=j.get('state','unknown'),scope=j.get('scope','full'),started=j.get('started'),finished=j.get('finished'),lanes=lanes))
    return out
def routes():
    j=read_json(STATE/'owner-route-probes.json')
    return {'verifiedAt':j.get('verifiedAt'),'routes':[{k:r.get(k) for k in ('provider','model','outcome','toolCallVerified','seconds','verifiedAt')} for r in j.get('routes',[]) if isinstance(r,dict)]}
def job_status():
    with LOCK:
        j=read_json(LAST)
        if j.get('state')=='running' and JOB is None:
            j.update(state='interrupted',finished=stamp(),message='Dashboard restarted or process ended without a final receipt')
        return j
def audit_evidence():
    # Only whitelisted metadata. Never serve raw session exports, tool arguments or asset paths.
    base=STATE/'session-audit/20261128-moneyprinter'
    r=read_json(base/'receipt.json')
    tests=read_json(base/'harness-fix-final.json')
    activation=read_json(base/'scoped-host-activation.json')
    allowed=('packages/core/agent-loop','packages/llm/llm-retry','packages/guard/repeat-tool-reminder')
    hashes=activation.get('packages',{})
    matched=False
    try:
        matched=set(hashes)==set(allowed) and all(hashlib.sha256((ROOT/k/'lib/index.js').read_bytes()).hexdigest()==hashes[k].get('sha256') for k in allowed)
    except (OSError,TypeError,AttributeError):pass
    current=bool(matched and activation.get('compiledSmoke') and activation.get('typecheckExit')==0 and activation.get('bundleExit')==0)
    build=read_json(STATE/'startup-acceptance/verified-build.json')
    # A later scoped activation does not certify the earlier full-build identity.
    supersedes=bool(activation.get('at') and activation['at']>(build.get('finished') or ''))
    memory=[]
    for name in ('scope-correction-memory.json','activation-memory.json'):
        rows=read_json(base/name)
        if isinstance(rows,list):
            memory.extend({'record':'Scope correction' if name.startswith('scope') else 'Runtime activation','bank':x.get('bank'),'state':x.get('state')} for x in rows if isinstance(x,dict))
    return {'available':bool(r),'scope':'Disposable Harness test only','at':r.get('at'),
        'metrics':{k:r.get(k) for k in ('events','calls','exactDuplicates','retries')},'tokens':{k:r.get('tokens',{}).get(k) for k in ('total','cacheRead','input','output')},
        'focused':{'passed':tests.get('numPassedTests'),'failed':tests.get('numFailedTests'),'failedSuites':tests.get('numFailedTestSuites'),'suites':len(tests.get('testResults',[]))},
        'activation':{'at':activation.get('at'),'packages':len(allowed) if matched else 0,'hashesMatch':matched,'verified':current,'supersedesFullBuild':supersedes},
        'memory':memory,'fixes':[
        ['DSH-018','Exact project-memory bank mapping'],['DSH-016','Step-local tool event processing'],['DSH-037','Targeted discovery advisory'],['DSH-040','Explicit unavailable-circuit retry bypass']],
        'pending':['Automatic verified vision routing','Unattended recovery','Post-fix comparative performance','Full build and regression acceptance']}
def build_state():
    j=read_json(STATE/'startup-acceptance/verified-build.json')
    run=j.get('run',''); gates=[]
    if re.fullmatch(r'[A-Za-z0-9_-]{1,100}',run):
        try:
            log='\n'.join(p.read_text(errors='replace') for p in (STATE/'startup-acceptance'/run/'complete-build.log',STATE/'startup-acceptance'/run/'artifacts.log',STATE/'startup-acceptance'/run/'aggregate-checks.log') if p.is_file())
            gates=[line for line in log.splitlines() if re.fullmatch(r'run-gates: (?:start|PASS|FAIL|SKIP) [A-Za-z0-9 .:_()/-]{1,140}',line)][-12:]
        except OSError:pass
    return {**{k:j.get(k) for k in ('state','started','finished','run','scope','toolchain','client','artifactCheckpointAt')},'steps':[{k:x.get(k) for k in ('name','exit','seconds')} for x in j.get('steps',[])], 'sourceFiles':j.get('source',{}).get('count'),'artifactFiles':j.get('artifacts',{}).get('count'),'gates':gates}
def plugin_catalog():
    j=read_json(STATE/'plugin-acceptance/catalog.json')
    build=read_json(STATE/'startup-acceptance/verified-build.json')
    live=read_json(STATE/'plugin-acceptance/live-plugin-receipt.json')
    verified=bool(not audit_evidence()['activation']['supersedesFullBuild'] and live.get('passed') and build.get('state') in ('local-ready','verified') and live.get('buildRun')==build.get('run') and live.get('artifactSHA256')==build.get('artifacts',{}).get('sha256'))
    # Evidence is a timestamped mount check for this artifact, not an ongoing health probe.
    names={r.get('name') for r in j.get('packages',[]) if isinstance(r,dict)}
    active=set();preset_active=set()
    def package_name(name):
        if not isinstance(name,str):return None
        parts=name.split('/')
        return '/'.join(parts[:2]) if name.startswith('@') else parts[0]
    if verified:
        active={package_name(r.get('moduleName')) for r in live.get('entries',[]) if r.get('enabled') and r.get('fiberPhase')=='active'} & names
        preset_active={package_name(r.get('moduleName')) for p in live.get('presets',[]) for r in p.get('rows',[]) if r.get('enabled') and r.get('fiberPhase')=='active'} & names
    packages=[]
    for r in j.get('packages',[]):
        if not isinstance(r,dict):continue
        row={k:r.get(k) for k in ('name','kind','version','experimental','role','compatibility','approval','runtimeTest','services','references','path')}
        row['provenance']='Canonical repository manifest: '+str(r.get('path',''))+'/package.json'
        row['runtimeTest']='live-host-mount-verified' if row['name'] in active else 'live-preset-mount-verified' if row['name'] in preset_active else 'not-individually-exercised'
        packages.append(row)
    evidence={'verified':verified,'historical':bool(live.get('passed')),'at':live.get('finished'),'buildRun':live.get('buildRun') if verified else None,'counts':live.get('counts',{}) if verified else {},'mappedHostPackages':len(active),'mappedPresetOnlyPackages':len(preset_active-active)}
    external=read_json(STATE/'external-plugin-evaluation/20261130/catalog.json')
    return {'external':external,'at':j.get('at'),'revision':j.get('revision'),'inputSHA256':j.get('inputSHA256'),'runtimeVersion':j.get('runtimeVersion'),'counts':j.get('counts',{}),'packages':packages,'liveEvidence':evidence,'profiles':[{**{k:r.get(k) for k in ('name','bundles','skippedBundles','patchWarnings','permissionWarnings')},'rows':[{k:x.get(k) for k in ('plugin','state','resolution','version')} for x in r.get('rows',[]) if isinstance(x,dict)]} for r in j.get('profiles',[]) if isinstance(r,dict)],'limitations':j.get('limitations',[])}
def startup_state():
    p=sorted((STATE/'startup-acceptance').glob('startup-*/receipt.json'),key=lambda x:x.stat().st_mtime,reverse=True)
    if not p:return {}
    j=read_json(p[0])
    return {k:j.get(k) for k in ('started','finished','medians','passed','targetsMet','artifactsUnchanged','sourceUnchanged','releaseHoldPreserved')}
def actions(l,s,release,dirty,upstream):
    maintenance=not any(l.values()) and s['web'] not in ('active','activating') and s['localWeb'] not in ('active','activating') and job_status().get('state')!='running'
    reason='Regression, headless job, web service or another operation is active'
    return {
      'launch':{'enabled':s['localWeb']=='active' or (s['web'] not in ('active','activating') and not busy(STATE/'regression/full-regression.lock',True) and job_status().get('state')!='running' and (ROOT/'apps/cli/lib/bin.js').is_file() and (ROOT/'apps/web/dist/index.html').is_file()),'reason':'Existing local preview available' if s['localWeb']=='active' else 'Accepted web service already active' if s['web'] in ('active','activating') else 'Maintenance active' if l['regression'] or job_status().get('state')=='running' else 'Existing artifacts required' if not ((ROOT/'apps/cli/lib/bin.js').is_file() and (ROOT/'apps/web/dist/index.html').is_file()) else ''},
      'stopLocal':{'enabled':s['localWeb'] in ('active','activating'),'reason':'' if s['localWeb'] in ('active','activating') else 'Local preview not running'},
      'fetch':{'enabled':maintenance,'reason':'' if maintenance else reason},
      'pluginScan':{'enabled':not busy(STATE/'regression/full-regression.lock',True) and job_status().get('state')!='running','reason':'Read-only scan; blocked only by exclusive artifact maintenance or another dashboard operation'},
      'localBuild':{'enabled':maintenance and not release,'reason':'Stop local DeepSeek after finishing your work, then build latest for testing' if s['localWeb'] in ('active','activating') else 'Maintenance requires release hold' if release else '' if maintenance else reason},
      'build':{'enabled':maintenance and not release,'reason':'Candidate build requires release hold' if release else '' if maintenance else reason},
      'benchmark':{'enabled':maintenance and not release and build_state()['state']=='verified','reason':reason if not maintenance else 'Requires a verified build and release hold' if release or build_state()['state']!='verified' else ''},
      'full':{'enabled':maintenance and not release,'reason':'Maintenance requires release hold' if release else '' if maintenance else reason},
      'repair':{'enabled':maintenance and not release and (STATE/'regression/20261128-full-01/receipt.json').is_file(),'reason':'Maintenance requires release hold' if release else '' if maintenance else reason},
      'update':{'enabled':False,'reason':'Review and commit custom changes first; DSH-036 merge/promotion workflow not implemented' if dirty else 'DSH-036 reviewed merge/promotion workflow not implemented'},
      'promote':{'enabled':False,'reason':'Independent acceptance and release gates are not controlled by this dashboard'},
    }
def snapshot():
    global CACHE
    with LOCK:
        if CACHE[1] and time.monotonic()-CACHE[0]<3:return CACHE[1]
        rows=plan(); counts=Counter(r['status'] for r in rows); l=locks()
        services={k:active_service(k) for k in SERVICES}
        head=git('rev-parse','HEAD'); up=git('rev-parse','--verify','refs/s2/upstream/master')
        dirty_rc,dirty_text=command(['git','status','--porcelain','--untracked-files=normal']); dirty=dirty_rc!=0 or bool(dirty_text)
        # Do not disclose filenames, raw logs, credentials or session contents.
        divergence=git('rev-list','--left-right','--count','HEAD...refs/s2/upstream/master') if up else ''
        j=dict(at=stamp(),rows=rows,counts=dict(counts),usabilityCounts=dict(Counter(r["usability"] for r in rows)),locks=l,services=services,release=RELEASE.is_file(),revision=head,upstream=up,divergence=divergence,dirty=dirty,
            buildMarker=(ROOT/'.s2-linux-build-ready').is_file(),clientRecord=(ROOT/'.dsh-build/client-build-environment.json').is_file(),
            auditEvidence=audit_evidence(),buildReceipt=build_state(),startup=startup_state(),regressions=receipts(),routes=routes(),job=job_status(),actions=actions(l,services,RELEASE.is_file(),dirty,up),
            root=str(ROOT),capabilities=[
             ['Native inference','DSH-006','Real free inference and native tool calls verified'],
             ['Headless execution','DSH-023','Canonical native job runner'],
             ['Hindsight memory','DSH-010','Retain and recall verified; isolation acceptance pending'],
             ['Bounded delegation','DSH-020','Two real specialist children verified'],
             ['Provider fallback','DSH-014','Controlled real free fallback verified'],
             ['Browser QA','DSH-022','Fixture mobile and desktop verification; actual app pending'],
             ['Captain integration','DSH-030','Native worker active; production acceptance pending'],
             ['Session analytics','DSH-041','Metadata-only native receipts verified'],
             ['Free provider routing','DSH-005','Live route evidence, not guaranteed availability'],
             ['Startup separation','DSH-003','Local scoped host activation verified; aggregate acceptance pending']])
        CACHE=(time.monotonic(),j);return j
def launch():
    # Local owner testing is independent of production release approval.
    # The fixed launcher holds the shared regression lock throughout its lifetime.
    if active_service('web') in ('active','activating'):raise RuntimeError('Accepted web service already running')
    if active_service('localWeb') not in ('active','activating'):
        if busy(STATE/'regression/full-regression.lock',True):raise RuntimeError('Build or regression active; retry after maintenance')
        if not all(p.is_file() for p in (ROOT/'apps/cli/lib/bin.js',ROOT/'apps/web/dist/index.html')):raise RuntimeError('No existing web artifacts; use explicit build')
        code,_=command(['systemctl','--user','start',SERVICES['localWeb']],12)
        if code:raise RuntimeError('Local Web service did not start')
    from urllib.request import urlopen,Request
    from urllib.error import HTTPError
    end=time.monotonic()+90
    while time.monotonic()<end:
        if active_service('localWeb') not in ('active','activating'):raise RuntimeError('Local preview stopped; inspect private local-web.log')
        try:
            try:
                with urlopen('http://127.0.0.1:3080/',timeout=2) as r:ready=r.status==200
            except HTTPError as e:ready=e.code==401
            if ready:
                p=STATE/'local-web.log'
                with p.open('rb') as f:
                    f.seek(max(0,p.stat().st_size-65536));data=f.read().decode(errors='replace')
                urls=re.findall(r'http://127\.0\.0\.1:3080/\?token=[A-Za-z0-9._~%+-]+',data)
                if urls:return urls[-1]
        except (OSError,ValueError):pass
        time.sleep(.5)
    raise RuntimeError('Local preview not ready; inspect private local-web.log')
def operation(name):
    global JOB,CACHE
    with LOCK:
        CACHE=(0,None)
        s=snapshot()
        if name not in s['actions'] or name in ('launch','stopLocal'):raise RuntimeError('Unknown action')
        if not s['actions'][name]['enabled']:raise RuntimeError(s['actions'][name]['reason'])
        run='dashboard-'+datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')+'-'+uuid.uuid4().hex[:6]
        args=['/usr/bin/python3',str(HERE/'maintenance.py'),name,run]
        receipt={'id':run,'action':name,'state':'running','started':stamp(),'message':'Maintenance operation running; see structured receipt when complete'}
        save(LAST,receipt)
        try:
            with (STORE/(run+'.log')).open('xb') as log:
                JOB=subprocess.Popen(args,cwd=ROOT,env=ENV,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        except OSError:
            receipt.update(state='failed',finished=stamp(),message='Could not start maintenance process');save(LAST,receipt);raise RuntimeError('Could not start operation')
        proc=JOB
        def wait():
            global CACHE
            rc=proc.wait()
            with LOCK:
                receipt.update(state='passed' if rc==0 else 'failed',exit=rc,finished=stamp(),message=('Latest local artifacts built; click Open DeepSeek when the preview is ready. Production approval unchanged.' if name=='localBuild' else 'Operation finished; release approval unchanged') if rc==0 else 'Operation failed; inspect private maintenance receipt')
                save(LAST,receipt);CACHE=(0,None)
        threading.Thread(target=wait,daemon=True).start()
        CACHE=(0,None)
        return receipt
class Handler(BaseHTTPRequestHandler):
    server_version='S2-ControlCentre'
    def log_message(self,*args):pass
    def send_data(self,code,data,kind='application/json'):
        if kind=='application/json':data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY');self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers();self.wfile.write(data)
    def valid_host(self):return self.headers.get('Host')==f'{HOST}:{PORT}'
    def authorized(self):return secrets.compare_digest(self.headers.get('Authorization',''),'Bearer '+TOKEN)
    def do_GET(self):
        if not self.valid_host():return self.send_data(403,{'error':'Loopback host required'})
        path=urlsplit(self.path).path
        if path in ('/','/app.js','/style.css'):
            file={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}[path]
            kind={'/':'text/html; charset=utf-8','/app.js':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8'}[path]
            return self.send_data(200,(HERE/file).read_bytes(),kind)
        if path=='/health':return self.send_data(200,{'status':'ok'})
        if not self.authorized():return self.send_data(401,{'error':'Open through the desktop launcher'})
        try:
            if path=='/api/status':return self.send_data(200,snapshot())
            if path=='/api/captain':return self.send_data(200,captain_view.snapshot())
            if path=='/api/plugins':return self.send_data(200,plugin_catalog())
            if path=='/api/history':return self.send_data(200,{'history':(ROOT/'docs/s2/HISTORY.md').read_text()})
            return self.send_data(404,{'error':'Unknown endpoint'})
        except Exception:return self.send_data(500,{'error':'Could not read verified operational state'})
    def do_POST(self):
        if not self.valid_host() or self.headers.get('Origin')!=ORIGIN or not self.authorized():return self.send_data(403,{'error':'Owner authorization and same origin required'})
        if self.headers.get('Content-Length','0')!='0':return self.send_data(400,{'error':'No arbitrary input accepted'})
        path=urlsplit(self.path).path
        try:
            if path=='/api/launch':
                with LOCK:
                    if job_status().get('state')=='running':raise RuntimeError('Maintenance operation active')
                    url=launch()
                return self.send_data(200,{'url':url})
            if path=='/api/stop-local':
                with LOCK:
                    code,_=command(['systemctl','--user','stop',SERVICES['localWeb']],30)
                    if code:raise RuntimeError('Could not stop local preview')
                    global CACHE
                    CACHE=(0,None)
                return self.send_data(200,{'message':'Local preview stopped; maintenance can proceed if idle'})
            if path.startswith('/api/actions/'):return self.send_data(202,operation(path.rsplit('/',1)[1]))
            return self.send_data(404,{'error':'Unknown operation'})
        except RuntimeError as e:return self.send_data(409,{'error':str(e)})
        except Exception:return self.send_data(500,{'error':'Operation failed safely'})
if __name__=='__main__':
    server=ThreadingHTTPServer((HOST,PORT),Handler)
    tokenfile=STORE/'access.token'
    tmp=STORE/'access.tmp';tmp.write_text(TOKEN+'\n');tmp.replace(tokenfile);tokenfile.chmod(0o600)
    server.serve_forever()
