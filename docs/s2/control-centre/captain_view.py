"""Read-only, bounded, metadata-only Captain integration view."""
import json,re,time,subprocess
from pathlib import Path
from datetime import datetime,timezone
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request,build_opener,HTTPRedirectHandler
from urllib.error import HTTPError
from threading import Lock

HOME=Path.home()
CAP=HOME/'dev/S2-AI-Captain'
DSH=HOME/'dev/deepseek-harness'
STATE=HOME/'.local/state/s2-deepseek'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def probe(url,key_path=None,fields=()):
    start=time.monotonic()
    try:
        headers={'Accept':'application/json'}
        if key_path:
            key=key_path.read_text().strip()
            if not key:return {'http':None,'state':'unconfigured'}
            headers['Authorization']='Bearer '+key
        with build_opener(NoRedirect()).open(Request(url,headers=headers),timeout=4) as r:
            status=r.status
            payload={}
            if fields:
                try:
                    raw=json.loads(r.read(65536))
                    if isinstance(raw,dict):
                        payload={k:raw[k] for k in fields if k in raw and isinstance(raw[k],(str,bool,int))}
                        if 'git' in fields and isinstance(raw.get('git'),dict):
                            rev=raw['git'].get('revision')
                            if isinstance(rev,str) and re.fullmatch(r'[a-f0-9]{7,64}',rev):payload['revision']=rev
                        if 'projects' in fields and isinstance(raw.get('projects'),list):
                            payload['projects']=[x for x in raw['projects'] if x in ('deepseek-harness','s2-ai-captain','ilmun-noor')]
                except (ValueError,TypeError):pass
            return {'http':status,'state':'reachable','ms':round((time.monotonic()-start)*1000),'data':payload}
    except HTTPError as e:return {'http':e.code,'state':'protected' if e.code in (401,403) else 'unavailable','ms':round((time.monotonic()-start)*1000)}
    except (OSError,ValueError):return {'http':None,'state':'unavailable','ms':round((time.monotonic()-start)*1000)}
    except Exception:return {'http':None,'state':'unavailable'}

def ledger():
    rows=[]
    try:
        for line in (CAP/'docs/CAPTAIN-CAPABILITY-LEDGER.md').read_text().splitlines():
            if not re.match(r'^\| [A-Z]+-\d{2} \|',line):continue
            cells=[v.strip() for v in line.strip('|').split('|')]
            if len(cells)!=3:continue
            id,title,evidence=cells
            rows.append({'id':id,'title':title,'record':evidence,'basis':'Canonical ledger; historical/source evidence, not a live test'})
    except OSError:pass
    return rows

# Prompts are manual tests, not executed by the dashboard. Existing owner and service
# boundaries remain in force. Never ask Captain to invent a result or run a paid route.
PROMPTS=[
 ('CT-01','DeepSeek connection','DEV-01 / DSH-030','Read-only','Check your DeepSeek Harness integration using your actual authenticated integration status. Report native worker reachability, free-only policy, execution readiness and supported projects. Do not submit a job or reveal credentials.','An actual integration response or precise blocker; distinguish reachable from ready.','Native worker health and signed-in Captain integration are separate.'),
 ('CT-02','Free model routing','CHAT-02 / DSH-005,040','Free inference','Using only a verified free route, reply with CAPTAIN_ROUTE_TEST_OK. Show actual requested provider/model, reported model, elapsed time and fallback if any. If no eligible free route is available, report it; do not use paid inference.','Exact marker plus real inspector receipt; no invented quota or billing.','Requires signed-in Captain and eligible R0 model.'),
 ('CT-03','Shared project memory','MEM-01,02 / DSH-010,018','Read-only','Recall the latest DeepSeek Harness engineering audit from its canonical project bank if you have authorized access. State the verified focused test count and remaining limitations. Cite the memory evidence and distinguish it from personal memory. Do not write anything or access unrelated banks.','150/150 focused tests, scoped activation, outstanding vision and unattended recovery, or a genuine access blocker.','Captain project-bank access is not assumed; personal memory stays separate.'),
 ('CT-04','Native coding delegation','AGENT-03 / DSH-020,030','Read-only job','deepseek: deepseek-harness: Read package.json in the canonical repository and report its actual package name. Read only; no writes, installs, commits, deployments or paid models. Provide native job and session IDs, tool results and terminal state. If the execution gate is closed, stop and report that.','Native job receipt, actual file read, exact package name; or explicit release/quota gate.','Owner-only authenticated worker job; current gate may prevent execution.'),
 ('CT-05','Session continuation','AGENT-04 / DSH-019,024','Read-only job','Using the job ID from CT-04, resume that exact authorized DeepSeek job/session via the native integration. Verify the previous package-name result and read the version field. Do not create a fresh job session or modify files. Report both job IDs and the same session ID, or state the precise blocker.','Same native session ID and independently verified version; no replay or unrelated mutation.','Run CT-04 successfully first; use the existing Integrations history Resume control for the actual job ID if Captain chat does not dispatch resume natively.'),
 ('CT-06','Technical inspector','UI-03 / DSH-025,041','Read-only','Show the execution receipt for my latest test: real provider/model, tool names, duration, token counts, fallbacks, and terminal status. Distinguish cache-read tokens from billing. Do not expose private reasoning or secrets.','Trace data matches actual events, unknown fields marked unknown.','Inspect Captain Technical Inspector after a real test.'),
 ('CT-07','Tools and MCP','REM-01 / DSH-016','Read-only','Use your authorized S2 MCP integration to check git status for the Captain canonical project. Do not modify files. Show the tool receipt and any permission requirement. Do not claim execution if approval or connectivity is missing.','Actual authorized tool receipt and git status, or precise blocker.','Respect existing Captain authorization; no bypass.'),
 ('CT-08','Asset catalogue connection','MEDIA-02 / DSH-030','Read-only','Use the existing MoneyPrinterTurbo asset catalogue integration to report available asset library status for an authorized project. Do not register folders, scan private files, generate content or change any assets. Report the real tool receipt or explain why the connection is unavailable.','Actual catalogue status or explicit unsupported/unavailable result; no generated media.','Catalogue connection distinct from production rendering.'),
 ('CT-09','Search and sources','CHAT-03 / DSH-016','Free only','Using your existing approved free web-search route, find the official DeepSeek Harness repository and give its URL with a real source receipt. No paid search or speculative results.','Working official link and actual search receipt, or precise unavailable status.','Use existing free search, not an invented citation.'),
 ('CT-10','Recovery and no duplicate effects','AGENT-04 / DSH-029,038','Read-only','Inspect the status of my most recent authorized DeepSeek job. Distinguish inference failure from background job settlement and independently verified completion. Do not rerun the job or change its output. Report exact receipt evidence and next recovery step.','Accurate separate states and no job replay; report if no authorized receipt exists.','Requires an existing job in the signed-in owner scope.')
]
def owner_priorities():
    rows=[]
    try:
        plan=(CAP/'docs/CAPTAIN-LIVING-MASTER-PLAN.md').read_text()
        segment=plan.split('## Current owner acceptance and recovery priorities',1)[1].split('\n## ',1)[0]
        for line in segment.splitlines():
            if not re.match(r'^\| P\d{2} ',line):continue
            cells=[x.strip() for x in line.strip('|').split('|')]
            if len(cells)==3:rows.append(dict(zip(('workstream','status','nextGate'),cells)))
    except (OSError,IndexError):pass
    return rows

def storage_evidence():
    path=HOME/'.local/state/s2tech-release/captain-storage-20261128/database-acceptance.json'
    try:
        j=json.loads(path.read_text())
        ok=all(j.get(k) is True for k in ('pass','insert','read','ownerScopedRead','ownerScopedUpdate','update','delete','rolledBack'))
        return {'verified':ok,'scope':'Production database fixture; signed-in UI not yet accepted','at':datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).isoformat()}
    except (OSError,ValueError):return {'verified':False,'scope':'No verified database receipt'}

def prompts():
    return [dict(zip(('id','title','links','kind','prompt','expected','prerequisite'),v)) for v in PROMPTS]

_lock=Lock();_cache=(0,None)
def snapshot():
    global _cache
    with _lock:
        if _cache[1] and time.monotonic()-_cache[0]<20:return _cache[1]
        targets=[
         ('captainPublic','Captain public health','https://ai.s2tech.co.za/captain/api/health',None,('service','status','version','git')),
         ('captainReady','Captain public configuration readiness','https://ai.s2tech.co.za/captain/api/ready',None,('service','status')),
         ('captainAuth','Captain integration access boundary','https://ai.s2tech.co.za/captain/api/integrations',None,()),
         ('captainLocal','Captain local preview','http://127.0.0.1:3000/captain/api/health',None,('service','status','version','git')),
         ('nativeWorker','Native DeepSeek worker (authenticated)','http://127.0.0.1:18791/health',HOME/'.config/s2/captain/dsh-bridge.key',('engine','freeOnly','ready','eligible','activeJobs','projects')),
         ('deepseekWeb','DeepSeek local Web','http://127.0.0.1:3080/',None,()),
         ('hindsight','Hindsight private tunnel','http://127.0.0.1:18890/health',None,()),
         ('gateway','S2 AI Gateway','http://127.0.0.1:8788/health',None,()),
         ('router','9Router endpoint','http://127.0.0.1:20128/v1/models',None,()),
         ('media','MoneyPrinterTurbo API','http://127.0.0.1:8080/docs',None,()),
         ('mediaWeb','MoneyPrinterTurbo WebUI','http://127.0.0.1:8501/',None,()),
         ('ollama','Local Ollama','http://127.0.0.1:11434/api/version',None,('version',))]
        def run(t):
            id,title,url,key,fields=t
            row=probe(url,key,fields);row.update(id=id,title=title)
            return row
        with ThreadPoolExecutor(max_workers=6) as pool:checks=list(pool.map(run,targets))
        worker=next(r for r in checks if r['id']=='nativeWorker')
        release=(DSH/'.s2-captain-worker-approved').is_file()
        data=worker.get('data',{})
        authenticated=worker.get('http')==200 and data.get('engine')=='deepseek-native-wsl' and data.get('freeOnly') is True
        gate='ready' if authenticated and data.get('ready') is True else 'release held' if authenticated and not release else 'quota / readiness held' if authenticated else 'unverified'
        # Compare actual public image revision with canonical source, not its version label.
        source={'revision':None,'version':None,'pendingSource':None,'pendingDocs':None,'parity':'unknown'}
        try:
            revision=subprocess.check_output(['git','-C',str(CAP),'rev-parse','HEAD'],timeout=3,text=True).strip()
            dirty=subprocess.check_output(['git','-C',str(CAP),'status','--porcelain'],timeout=5,text=True).splitlines()
            version=json.loads((CAP/'package.json').read_text()).get('version')
            docs=sum(bool(re.fullmatch(r'(?: M (?:docs/[A-Za-z0-9_./-]+\.md|AGENTS\.md)|\?\? docs/[A-Za-z0-9_./-]+\.md)',x)) for x in dirty)
            public=next(x for x in checks if x['id']=='captainPublic').get('data',{})
            if re.fullmatch(r'[a-f0-9]{40}',revision):
                source.update(revision=revision,version=version,pendingSource=len(dirty)-docs,pendingDocs=docs,
                    parity='matched' if public.get('revision')==revision and len(dirty)==docs else 'different' if public.get('revision') else 'unknown')
        except (OSError,ValueError,subprocess.SubprocessError):pass
        result={'at':datetime.now(timezone.utc).isoformat(),'source':source,'checks':checks,'worker':{'authenticated':authenticated,'gate':gate,'releaseMarker':release,'eligible':data.get('eligible'),'activeJobs':data.get('activeJobs'),'projects':data.get('projects',[])},'ledger':ledger(),'prompts':prompts(),'ownerPriorities':owner_priorities(),'storageEvidence':storage_evidence(),'limits':['Health and readiness do not prove authenticated Captain-to-worker execution.','Public integration access is probed without a user session; 401/403 is a protected endpoint, not a failed integration.','No inference, job submission, media creation, credential disclosure or production changes performed by this dashboard.','Ledger statuses are historical/source records; use manual signed-in test prompts and native receipts for acceptance.']}
        _cache=(time.monotonic(),result)
        return result
