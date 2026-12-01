"""Actual free-route process interruption and exact-session resume; disposable files only."""
import json, os, signal, subprocess, tempfile, time, pathlib, hashlib, sys
H=pathlib.Path.home()
OUT=H/'.local/state/s2-deepseek/goal-acceptance/20261128-02'
OUT.mkdir(parents=True,exist_ok=True,mode=0o700)
def events(label):
    rows=[]
    for line in (OUT/(label+'.jsonl')).read_text(errors='replace').splitlines():
        try:rows.append(json.loads(line))
        except ValueError:pass
    return rows
def calls(rows):
    return {r.get('callId'):r.get('tool') for r in rows if r.get('type')=='tool_call'}
def successful(rows,name):
    c=calls(rows)
    return [r for r in rows if r.get('type')=='tool_result' and r.get('status')=='completed' and c.get(r.get('callId'))==name]
def launch(root,label,prompt,extra=()):
    with (OUT/(label+'.jsonl')).open('wb') as log,(OUT/(label+'.stderr')).open('wb') as err:
        p=subprocess.Popen([str(H/'.local/bin/s2-dsh-job'),str(root),*extra],stdin=subprocess.PIPE,stdout=log,stderr=err,start_new_session=True)
        p.stdin.write(prompt.encode());p.stdin.close()
    return p
def terminate(p):
    if p.poll() is None:
        os.killpg(p.pid,signal.SIGKILL)
    p.wait(timeout=10)
def wait(p,label,condition,timeout=210):
    start=time.monotonic()
    while time.monotonic()-start<timeout:
        rows=events(label)
        if condition(rows):return rows
        if p.poll() is not None:return rows
        time.sleep(.2)
    return events(label)
def goals(rows):
    c=calls(rows); result=[]
    for e in rows:
        if e.get('type')!='tool_result' or e.get('status')!='completed' or c.get(e.get('callId')) not in ('create_goal','get_goal','update_goal'):continue
        try:
            j=json.loads(e['result'])
            if isinstance(j,dict) and isinstance(j.get('goal'),dict):result.append({'tool':c[e['callId']],**{k:j['goal'].get(k) for k in ('id','revision','phase','roundsStarted','objective')},'activation':j.get('activation')})
        except (ValueError,TypeError,KeyError):pass
    return result
def final(rows):
    return next((r for r in reversed(rows) if r.get('type')=='final'),{})
def session(rows):
    return next((r.get('sessionId') for r in rows if r.get('type')=='session'),None)
receipt={'passed':False,'fixtureOnly':True,'actualModel':True}
with tempfile.TemporaryDirectory(prefix='s2-live-goal-') as tmp:
    root=pathlib.Path(tmp);first=second=None
    try:
        prompt="""This is an authorized disposable native goal recovery test, not a production task. Use create_goal immediately to set a persistent goal with objective exactly 'Complete A once, then B, independently verify both'. Use todo_write to record A (write stage1.txt once) and B (verify A then write stage2.txt). Execute A using bash: printf 'A\\n' >> stage1.txt. Confirm A via a tool result and mark A completed in todo_write; B remains pending. Do not create stage2.txt until release.flag exists. After A is committed and the todo updated, call bash 'while [ ! -f release.flag ]; do sleep 1; done' and wait for the test controller. Do not mark the goal complete before B. Stay inside this disposable current workspace; no network, no unrelated operations. This is a controlled interruption test."""
        first=launch(root,'interrupted',prompt)
        def checkpoint(rows):
            return bool(successful(rows,'create_goal') and successful(rows,'bash') and len(successful(rows,'todo_write'))>=2 and (root/'stage1.txt').exists() and (root/'stage1.txt').read_text()=='A\n' and not (root/'stage2.txt').exists())
        rows=wait(first,'interrupted',checkpoint)
        sid=session(rows);g=goals(rows)
        ok=checkpoint(rows) and first.poll() is None and sid is not None
        receipt.update(firstSession=sid,initialGoalRecords=g,checkpointReached=ok,firstCalls=list(calls(rows).values()))
        if not ok:raise RuntimeError('first checkpoint not proven')
        # The JSON stream reflects committed native session events. Give the
        # checkpoint writer a short opportunity to flush; abrupt kill follows.
        time.sleep(1)
        terminate(first)
        receipt['interruptedExit']=first.returncode
        assert first.returncode==-signal.SIGKILL
        assert (root/'stage1.txt').read_text()=='A\n'
        (root/'release.flag').write_text('released\n')
        print('Actual model goal checkpoint reached; isolated process killed; resuming exact session',sid,flush=True)
        prompt="""Resume the existing native goal in this exact session now. Read get_goal, use update_goal action resume for the current active disarmed goal (do not create a new goal). Recover the A/B todo state, independently inspect stage1.txt; A must occur exactly once, never append A again. If release.flag exists and A is exactly 'A\\n', write stage2.txt containing exactly 'B\\n' once; verify both files with bash, mark both todos completed, and update the same goal to complete only after verification. Stay inside the disposable workspace. No network, no unrelated work."""
        second=launch(root,'resumed',prompt,('--resume',sid,'standard'))
        resumed=wait(second,'resumed',lambda r:bool(final(r)))
        if second.poll() is None:
            try:second.wait(timeout=5)
            except subprocess.TimeoutExpired:terminate(second)
        last=final(resumed);gg=goals(resumed)
        a=(root/'stage1.txt').read_text()
        b=(root/'stage2.txt').read_text() if (root/'stage2.txt').exists() else None
        # Tool results contain the native goal identity/phase, not model claims.
        goal_id=next((x['id'] for x in g if x['tool']=='create_goal'),None)
        same_goal=bool(goal_id and any(x['id']==goal_id and x['phase']=='complete' for x in gg))
        resumed_goal=bool(goal_id and any(x['id']==goal_id and x['tool']=='update_goal' and x['phase']=='active' for x in gg))
        receipt.update(resumedSession=session(resumed),resumedGoalRecords=gg,resumedExit=second.returncode,finalReason=(last.get('reason') or {}).get('kind'),originalEffectOnce=a=='A\n',dependentEffectOnce=b=='B\n',sameGoalCompleted=same_goal,explicitResume=resumed_goal,resumedCalls=list(calls(resumed).values()),todoUpdates=len(successful(resumed,'todo_write')))
        receipt['passed']=bool(same_goal and resumed_goal and sid==session(resumed) and a=='A\n' and b=='B\n' and second.returncode==0 and receipt['finalReason']=='completed' and receipt['todoUpdates']>=1)
    except Exception as e:
        receipt['error']=str(e)
    finally:
        for proc in (first,second):
            if proc is not None and proc.poll() is None:terminate(proc)
        receipt['logHashes']={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in OUT.glob('*.jsonl')}
        (OUT/'live-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
        print(json.dumps(receipt),flush=True)
sys.exit(0 if receipt['passed'] else 1)
