#!/usr/bin/env python3
"""Read-only, one-file quality and credential-pattern checks; metadata-only result."""
import argparse,json,os,pathlib,re,subprocess,tempfile,time
HOME=pathlib.Path.home()
EVAL=HOME/'.local/state/s2-deepseek/external-plugin-evaluation/20261130'
CHECKS={'shellcheck','hadolint','actionlint','gitleaks'}
def inspect_file(root,relative,check,*,home=HOME):
    root=pathlib.Path(root).resolve()
    path=pathlib.Path(relative)
    if path.is_absolute() or not path.parts or '..' in path.parts or check not in CHECKS:
        raise ValueError('invalid scope or check')
    target=(root/path).resolve(strict=True)
    if not target.is_relative_to(root) or not target.is_file() or target.stat().st_size>2*1024*1024:
        raise ValueError('expected one in-workspace file no larger than 2 MiB')
    if any(x in ('.git','node_modules','.dsh','local-auth','.ssh') for x in path.parts) or target.name in ('.env','.npmrc','config.json','api.key') or target.name.startswith('.env.'):
        raise ValueError('sensitive or generated path excluded')
    # Do not let arbitrary model-provided filenames become options.
    if check=='shellcheck' and target.suffix not in ('.sh','.bash'):raise ValueError('shell script expected')
    if check=='hadolint' and not (target.name=='Dockerfile' or target.name.startswith('Dockerfile.')):raise ValueError('Dockerfile expected')
    if check=='actionlint' and (target.suffix not in ('.yml','.yaml') or path.parts[:2]!=('.github','workflows')):raise ValueError('workflow expected')
    exe=home/'.local/bin'/check if check!='gitleaks' else home/'.local/state/s2-deepseek/external-plugin-evaluation/20261130/gitleaks/gitleaks'
    if not exe.is_file():return {'check':check,'status':'UNAVAILABLE','exit':None}
    start=time.monotonic()
    with tempfile.TemporaryDirectory(prefix='s2-quality-') as tmp:
        tmp=pathlib.Path(tmp);fixture=tmp/'input';fixture.mkdir()
        isolated=tmp/'home';isolated.mkdir()
        env={'PATH':str(home/'.local/bin')+':/usr/bin:/bin','HOME':str(isolated),'XDG_CONFIG_HOME':str(isolated),'LANG':'C.UTF-8','CI':'true'}
        # Scan a copy, never index the original path or allow project hooks/config.
        copy=fixture/target.name;copy.write_bytes(target.read_bytes());copy.chmod(0o600)
        report=tmp/'report.json'
        if check=='gitleaks':
            args=[str(exe),'dir',str(fixture),'--redact=100','--no-banner','--report-format','json','--report-path',str(report)]
        elif check=='shellcheck':args=[str(exe),'--format=json',str(copy)]
        elif check=='hadolint':args=[str(exe),'--format','json',str(copy)]
        else:args=[str(exe),'-format','{{json .}}',str(copy)]
        try:p=subprocess.run(args,cwd=tmp,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=30)
        except (OSError,subprocess.TimeoutExpired) as exc:return {'check':check,'status':'UNAVAILABLE','errorType':type(exc).__name__,'exit':None}
        # Count only; never expose a source line, matched credential or stderr.
        count=None
        try:
            if check=='gitleaks':data=json.loads(report.read_text()) if report.is_file() else []
            else:data=json.loads(p.stdout or b'[]')
            if isinstance(data,list):count=len(data)
        except (ValueError,OSError):pass
        return {'check':check,'status':'PASS' if p.returncode==0 else 'FINDINGS' if p.returncode==1 else 'ERROR',
                'exit':p.returncode,'findings':count,'elapsedMs':round((time.monotonic()-start)*1000),'scope':'single copied file; no raw output; not full security acceptance'}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=pathlib.Path);p.add_argument('path');p.add_argument('check',choices=sorted(CHECKS))
    a=p.parse_args()
    try:r=inspect_file(a.root,a.path,a.check)
    except (ValueError,OSError) as e:r={'status':'INVALID','errorType':type(e).__name__}
    print(json.dumps(r))
    return 0 if r['status']=='PASS' else 1
if __name__=='__main__':raise SystemExit(main())
