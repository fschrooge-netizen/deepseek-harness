#!/usr/bin/env python3
"""Stage existing owner skill bundles; never execute their resources or overwrite native variants."""
import hashlib,json,os,re,shutil,stat,subprocess,tempfile
from datetime import datetime,timezone
from pathlib import Path
HOME=Path.home(); SRC=Path('/mnt/d/dev/s2-skills'); ROOT=HOME/'.local/share/s2-skills'
STATE=HOME/'.local/state/s2-deepseek/skill-acceptance';STATE.mkdir(parents=True,exist_ok=True,mode=0o700)
os.umask(0o077)
def sha(b):return hashlib.sha256(b).hexdigest()
def bundle_names(root):return {p.name for p in root.iterdir() if p.is_dir() and (p/'SKILL.md').is_file()}
def excluded(path):
    return any(x in {'.git','__pycache__','node_modules','.venv'} for x in path.parts) or path.suffix.lower() in {'.pyc','.log','.bak','.tar'}
def inventory(p,dest=None):
    files={};skipped=[]
    for base,dirs,names in os.walk(p,followlinks=False):
        for name in dirs+names:
            f=Path(base)/name;rel=f.relative_to(p);st=f.lstat()
            if stat.S_ISLNK(st.st_mode) or not(stat.S_ISREG(st.st_mode) or stat.S_ISDIR(st.st_mode)):
                raise RuntimeError('Unsafe bundle resource '+str(rel))
            if not stat.S_ISREG(st.st_mode):continue
            if excluded(rel):skipped.append(str(rel));continue
            if re.search(r'(^|/)(\.env($|\.)|credentials\.|id_rsa|id_ed25519|.*\.(pem|key|pfx|p12)$)',str(rel),re.I):raise RuntimeError('Sensitive filename excluded from migration')
            data=f.read_bytes();after=f.stat()
            if (st.st_size,st.st_mtime_ns)!=(after.st_size,after.st_mtime_ns):raise RuntimeError('Source changed during read')
            files[str(rel)]={'sha256':sha(data),'bytes':len(data)}
            if dest is not None:
                out=dest/rel;out.parent.mkdir(parents=True,exist_ok=True)
                out.write_bytes(data);out.chmod(0o700 if out.suffix=='.sh' else 0o600)
                if sha(out.read_bytes())!=files[str(rel)]['sha256']:raise RuntimeError('Copy mismatch')
    return files,skipped
def main():
    native=bundle_names(ROOT);legacy=bundle_names(SRC)
    if not native<=legacy:raise RuntimeError('Native-only entries require review')
    stage=Path(tempfile.mkdtemp(prefix='migration-',dir=STATE))
    receipt={'at':datetime.now(timezone.utc).isoformat(),'nativeBefore':len(native),'legacy':len(legacy),'bundles':[],'state':'staging'}
    for name in sorted(legacy):
        if name in native:
            files,skipped=inventory(ROOT/name)
            shutil.copytree(ROOT/name,stage/name,symlinks=False)
            receipt['bundles'].append({'name':name,'action':'preserve-native','files':files,'excluded':skipped})
        else:
            files,skipped=inventory(SRC/name,stage/name)
            receipt['bundles'].append({'name':name,'action':'migrate-existing','files':files,'excluded':skipped})
        if len(receipt['bundles'])%25==0:print('Staged',len(receipt['bundles']),flush=True)
    rc=subprocess.run(['node','docs/s2/control-centre/skill-library-audit.mjs',str(stage)]).returncode
    if rc:raise RuntimeError('Native loader rejected staged library; original unchanged at '+str(stage))
    for name in sorted(legacy-native):
        dest=ROOT/name
        if dest.exists() or dest.is_symlink():raise RuntimeError('Unexpected existing destination '+name)
        (stage/name).rename(dest)
    assert bundle_names(ROOT)==legacy
    # Atomic symlink replacement: only replace the known legacy DeepSeek alias.
    alias=HOME/'.dsh/skills'
    if not alias.is_symlink() or alias.resolve()!=SRC.resolve():raise RuntimeError('Unexpected existing skills alias')
    tmp=alias.with_name('.skills-native-pending')
    if tmp.exists() or tmp.is_symlink():raise RuntimeError('Stale pending alias')
    tmp.symlink_to(ROOT,target_is_directory=True);os.replace(tmp,alias)
    assert alias.resolve()==ROOT.resolve()
    rc=subprocess.run(['node','docs/s2/control-centre/skill-library-audit.mjs',str(ROOT),'--canonical']).returncode
    if rc:
        tmp.symlink_to(SRC,target_is_directory=True);os.replace(tmp,alias)
        raise RuntimeError('Canonical acceptance failed; legacy alias restored, native copies preserved')
    receipt.update(state='verified',nativeAfter=len(bundle_names(ROOT)),legacyPreserved=True,alias=str(alias),canonicalRoot=str(ROOT),rollback='Restore only the previous alias to /mnt/d/dev/s2-skills; retain verified native copies.')
    f=STATE/'migration.json';t=f.with_suffix('.tmp');t.write_text(json.dumps(receipt,indent=2)+'\n');os.replace(t,f)
    shutil.rmtree(stage)
    print('Migration verified:',len(legacy-native),'additional bundles;',len(native),'native bundles preserved;',len(legacy),'canonical bundles',flush=True)
if __name__=='__main__':main()
