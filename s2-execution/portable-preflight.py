#!/usr/bin/env python3
"""Read-only portability inventory. No installs, service changes, secrets or execution gates."""
import json, os, pathlib, platform, re, shutil, subprocess
ROOT=pathlib.Path(__file__).resolve().parent.parent
HOME=pathlib.Path.home()
def version(command):
    try:
        run=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=8)
        return {'exit':run.returncode,'version':run.stdout.splitlines()[0][:120] if run.returncode==0 and run.stdout else None}
    except (OSError,subprocess.TimeoutExpired) as e:
        return {'exit':None,'error':type(e).__name__}
def node_supported(value):
    m=re.fullmatch(r'v?(\d+)\.(\d+)\.(\d+)',value or '')
    if not m:return False
    v=tuple(map(int,m.groups()))
    return (v[0]==24 and v>=(24,22,3)) or v>=(26,13,1)
def inventory():
    package=json.loads((ROOT/'package.json').read_text())
    managed=HOME/'.local/opt/s2-git/usr/bin/git'
    commands={'node':['node','--version'],'pnpm':['pnpm','--version'],'git':[str(managed) if managed.is_file() else 'git','--version'],'python3':['python3','--version'],'zstd':['zstd','--version'],'ffmpeg':['ffmpeg','-version'],'flock':['flock','--version']}
    tools={k:version(v) for k,v in commands.items()}
    expected=package.get('packageManager','');actual=tools['pnpm'].get('version')
    paths={'native_launcher':HOME/'.local/bin/s2-dsh','headless_profile':HOME/'.dsh/profiles/headless/cordis.patch.yml','web_profile':HOME/'.dsh/profiles/web/cordis.patch.yml','credential_store':HOME/'.dsh/.credentials.yaml','hindsight_credential':HOME/'.config/s2/hindsight/api.key','gateway_client_config':HOME/'.config/s2-ai-gateway/clients.json','native_build_marker':ROOT/'.s2-linux-build-ready','compiled_cli':ROOT/'apps/cli/lib/bin.js','web_assets':ROOT/'apps/web/dist/index.html'}
    return {'purpose':'diagnostic only; never blocks launch','platform':platform.system(),'architecture':platform.machine(),'wsl':'microsoft' in platform.release().lower(),'repo':str(ROOT),'base':version(['git','rev-parse','HEAD']).get('version'),'packageVersion':package.get('version'),'declaredRequirements':{'node':package.get('engines',{}).get('node'),'packageManager':expected},'tools':tools,'nodeSupportedByCurrentManifest':node_supported(tools['node'].get('version')) if package.get('engines',{}).get('node')=='^24.22.3 || >=26.13.1' else None,'pnpmExactDeclaredVersion':expected==f'pnpm@{actual}' if actual else False,'localPrerequisitesPresent':{k:p.exists() for k,p in paths.items()},'notes':['Existing launchers and machine-specific credentials must be provisioned locally on each destination.','Presence does not establish valid authentication or service health.','Version mismatch is reported, not automatically repaired.','No copied credentials, no Windows dependency installation and no production deployment.']}
if __name__=='__main__':print(json.dumps(inventory(),indent=2))
