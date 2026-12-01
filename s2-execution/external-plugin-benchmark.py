#!/usr/bin/env python3
"""Pinned external CLI/MCP comparison, synthetic fixtures only, no production context."""
import asyncio, datetime as dt, hashlib, json, os, pathlib, resource, statistics, subprocess, tempfile, time
ROOT=pathlib.Path.home()/'.local/state/s2-deepseek/external-plugin-evaluation/20261130'
SENTINEL='S2_CANARY_FAILURE_78291'
def run(args,env,cwd,data=None):
    start=time.perf_counter()
    p=subprocess.run(args,input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=env,cwd=cwd,timeout=30)
    return p,round((time.perf_counter()-start)*1000,2)
async def context_index(text,env,cwd):
    start=time.perf_counter()
    p=await asyncio.create_subprocess_exec('/usr/bin/node',str(ROOT/'context-mode/cli.mjs'),'server','--agent','codex',cwd=cwd,env=env,stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.DEVNULL,limit=4*1024*1024)
    seq=0
    async def rpc(method,params=None,notify=False):
        nonlocal seq
        seq+=1
        msg={'jsonrpc':'2.0','method':method}
        if not notify:msg['id']=seq
        if params is not None:msg['params']=params
        p.stdin.write((json.dumps(msg)+'\n').encode());await p.stdin.drain()
        if notify:return
        while True:
            line=await asyncio.wait_for(p.stdout.readline(),20)
            if not line:raise RuntimeError('MCP ended early')
            r=json.loads(line)
            if r.get('id')==seq:
                if 'error' in r or r.get('result',{}).get('isError'):raise RuntimeError('MCP operation failed')
                return r['result']
    try:
        await rpc('initialize',{'protocolVersion':'2025-03-26','capabilities':{},'clientInfo':{'name':'s2-fixture','version':'1'}})
        await rpc('notifications/initialized',notify=True)
        idx=await rpc('tools/call',{'name':'ctx_index','arguments':{'content':text,'source':'fixture-log'}})
        found=await rpc('tools/call',{'name':'ctx_search','arguments':{'queries':[SENTINEL],'scope':'project'}})
        rendered=lambda r: '\n'.join(c.get('text','') for c in r.get('content',[]) if c.get('type')=='text')
        result=rendered(idx)+'\n'+rendered(found)
        rss=0
        try:
            rss=int(next(x.split()[1] for x in pathlib.Path(f'/proc/{p.pid}/status').read_text().splitlines() if x.startswith('VmRSS:')))
        except (OSError,StopIteration):pass
        return {'outputBytes':len(result.encode()),'sentinelRetained':SENTINEL in rendered(found),'elapsedMs':round((time.perf_counter()-start)*1000,2),'serverRssKiB':rss,'toolCalls':2}
    finally:
        p.stdin.close()
        try:await p.stdin.wait_closed()
        except (BrokenPipeError,ConnectionResetError):pass
        if p.returncode is None:
            p.terminate()
            try:await asyncio.wait_for(p.wait(),3)
            except asyncio.TimeoutError:p.kill();await p.wait()
def main():
    rows=[]
    for n in range(3):
        with tempfile.TemporaryDirectory(prefix='s2-ext-bench-') as t:
            wd=pathlib.Path(t);home=wd/'home';home.mkdir()
            env={'PATH':'/usr/bin:/bin','HOME':str(home),'XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'C.UTF-8','CI':'true'}
            # Search output with repeated routine diagnostics and one late, unique failure.
            log=''.join(f'INFO build step {i:05d}: unchanged cached dependency resolution and ordinary successful output\n' for i in range(4000))+'ERROR '+SENTINEL+' deployment health mismatch exit 1\n'
            f=wd/'fixture.log';f.write_text(log)
            native,ms=run(['/usr/bin/cat',str(f)],env,wd)
            rows.append({'mode':'raw','run':n,'outputBytes':len(native.stdout),'sentinelRetained':SENTINEL.encode() in native.stdout,'elapsedMs':ms,'exit':native.returncode,'toolCalls':1})
            # RTK dedicated log command; no automatic hooks, no live data.
            r,rtk_ms=run([str(ROOT/'rtk/rtk'),'log',str(f)],env,wd)
            rows.append({'mode':'rtk','run':n,'outputBytes':len(r.stdout),'sentinelRetained':SENTINEL.encode() in r.stdout,'elapsedMs':rtk_ms,'exit':r.returncode,'toolCalls':1})
            # Native targeted search is the relevant alternative, not only unbounded cat.
            p,ms=run([str(pathlib.Path.home()/'.local/bin/rg'),'-n',SENTINEL,str(f)],env,wd)
            rows.append({'mode':'native-rg','run':n,'outputBytes':len(p.stdout),'sentinelRetained':SENTINEL.encode() in p.stdout,'elapsedMs':ms,'exit':p.returncode,'toolCalls':1})
            for mode,data in [('context-mode',log),('rtk+context-mode',r.stdout.decode(errors='replace'))]:
                # Distinct isolated project roots prevent cross-run search contamination.
                c=wd/mode;c.mkdir();h=c/'home';h.mkdir()
                e={**env,'HOME':str(h),'XDG_CONFIG_HOME':str(h/'config'),'XDG_DATA_HOME':str(h/'data'),'XDG_CACHE_HOME':str(h/'cache')}
                try:v=asyncio.run(context_index(data,e,c));v.update(mode=mode,run=n,exit=0)
                except Exception as exc:v={'mode':mode,'run':n,'error':type(exc).__name__,'exit':1,'sentinelRetained':False}
                if mode.startswith('rtk+') and 'elapsedMs' in v:v['elapsedMs']+=rtk_ms;v['toolCalls']+=1
                rows.append(v)
    with tempfile.TemporaryDirectory(prefix='s2-gitleaks-fixture-') as t:
        wd=pathlib.Path(t);home=wd/'home';home.mkdir();d=wd/'scan';d.mkdir()
        # Generated nonfunctional test pattern, not a user credential.
        (d/'fixture.txt').write_text('github_token = "ghp_'+'aB3dE5fG7hJ9kL2mN4pQ6rS8tU0vW1xY2zA4"')
        env={'PATH':'/usr/bin:/bin','HOME':str(home),'LANG':'C.UTF-8'}
        p,ms=run([str(ROOT/'gitleaks/gitleaks'),'dir',str(d),'--redact=100','--no-banner','--report-format','json','--report-path',str(wd/'report.json')],env,wd)
        report=json.loads((wd/'report.json').read_text()) if (wd/'report.json').exists() else []
        security={'exit':p.returncode,'detected':len(report),'elapsedMs':ms,'redacted':all('aB3dE5fG7hJ9' not in json.dumps(x) for x in report),'passed':p.returncode==1 and bool(report) and all('aB3dE5fG7hJ9' not in json.dumps(x) for x in report)}
    summary={}
    for mode in sorted({r['mode'] for r in rows}):
        group=[r for r in rows if r['mode']==mode]
        summary[mode]={'allCorrect':all(r['sentinelRetained'] and r['exit']==0 for r in group),'medianOutputBytes':statistics.median(r['outputBytes'] for r in group) if all('outputBytes' in r for r in group) else None,'medianMs':statistics.median(r['elapsedMs'] for r in group) if all('elapsedMs' in r for r in group) else None,'medianRssKiB':statistics.median(r['serverRssKiB'] for r in group) if all('serverRssKiB' in r for r in group) else None}
    receipt={'at':dt.datetime.now(dt.timezone.utc).isoformat(),'scope':'synthetic repeated build log, three runs; byte count not token count; no provider or real deployment','versions':{'rtk':'1.3.0 Apache-only','context-mode':'2.2.4','gitleaks':'8.30.1'},'rows':rows,'summary':summary,'gitleaks':security}
    target=ROOT/'benchmark.json';target.write_text(json.dumps(receipt,indent=2)+'\n');target.chmod(0o600)
    print(json.dumps({'summary':summary,'gitleaks':security,'receipt':str(target)}))
if __name__=='__main__':main()
