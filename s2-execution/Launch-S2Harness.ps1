[CmdletBinding()]
param([ValidateSet('Web','DevWeb','Build','Update','Status')][string]$Mode='Web')
$ErrorActionPreference='Stop'
$repo='D:\dev\deepseek-harness'
$runner='D:\dev\s2-skills\s2-pnpm-single-store\scripts\Invoke-S2Pnpm.ps1'
$node='H:\Apps\NodeJS\24.22.3\node.exe'
if(!(Test-Path -LiteralPath $node)){throw 'Verified source-specific Node 24.22.3 runtime is missing.'}
$env:Path=(Split-Path -Parent $node)+';'+$env:Path
$git=(Get-Command git.exe -ErrorAction Stop).Source
$stampDir=Join-Path $env:USERPROFILE '.dsh\s2-source-runtime'
$stampPath=Join-Path $stampDir 'verified-build.json'
$depPath=Join-Path $stampDir 'installed-lock.txt'
$sourceEntry=Join-Path $repo 'apps\cli\src\bin.ts'
$official='https://github.com/deepseek-ai/deepseek-harness.git'
Set-Location -LiteralPath $repo
function GitChecked([string[]]$A){
  $out=& $git -C $repo @A
  if($LASTEXITCODE -ne 0){throw ('Git failed: '+($A -join ' '))}
  return $out
}
function Get-Head { (GitChecked @('rev-parse','HEAD') | Select-Object -Last 1).Trim() }
function Get-TrackedChanges { @(GitChecked @('status','--porcelain=v1','-uno')) }
function Get-SourceRuntime {
  @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe' OR Name = 'electron.exe'" |
    Where-Object {$_.CommandLine -match '(?i)(D:[/\\]dev[/\\]deepseek-harness[/\\].*apps[/\\]cli[/\\]src[/\\]bin\.ts|apps[/\\]cli[/\\]src[/\\]bin\.ts.*(?:\bweb\b|\bheadless\b|\bdesktop\b))'})
}
function Assert-Idle {
  if(@(Get-SourceRuntime).Count){throw 'A source Harness runtime is active. Finish its jobs before updating or rebuilding.'}
}
function Get-LegacySetup {
  # Transitional check: count actual installer/build descendants, never an idle console.
  $all=@(Get-CimInstance Win32_Process)
  $roots=@($all|Where-Object {$_.ProcessId -ne $PID -and $_.Name -eq 'powershell.exe' -and $_.CommandLine -match '(?i)-File\s+"?D:[/\\]dev[/\\]deepseek-harness[/\\]s2-execution[/\\]Launch-S2Harness\.ps1'})
  foreach($root in $roots){
    $ids=@([int]$root.ProcessId)
    do{
      $next=@($all|Where-Object {$ids -contains [int]$_.ParentProcessId -and $ids -notcontains [int]$_.ProcessId}|ForEach-Object {[int]$_.ProcessId})
      $ids+= $next
    }while($next.Count)
    if(@($all|Where-Object {$ids -contains [int]$_.ProcessId -and $_.ProcessId -ne $root.ProcessId -and $_.ProcessId -ne $PID -and $_.CommandLine -match '(?i)(Invoke-S2Pnpm\.ps1|scripts[/\\]build\.ts|pnpm.*(?:install|build:artifacts)|apps[/\\]cli[/\\]src[/\\]bin\.ts)'}).Count){return $true}
  }
  return $false
}
function Open-ExistingWeb {
  $listeners=@(Get-NetTCPConnection -LocalPort 3080 -State Listen -ErrorAction SilentlyContinue)
  if(!$listeners.Count){return $false}
  $expected=@(Get-SourceRuntime|ForEach-Object ProcessId)
  if(@($listeners|Where-Object {$expected -notcontains $_.OwningProcess}).Count){throw 'Port 3080 belongs to another application; no unknown interface opened.'}
  try {
    $response=Invoke-WebRequest -Uri 'http://127.0.0.1:3080' -UseBasicParsing -TimeoutSec 5
    if($response.StatusCode -ne 200){return $false}
  } catch {
    # The verified local runtime requires browser authentication.
    # An unauthenticated 401 proves the HTTP listener is responsive.
    if(!$_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 401){return $false}
  }
  Open-S2ChromeApp 'http://127.0.0.1:3080/'
  return $true
}
function Open-S2ChromeApp([string]$Url) {
  $uri=[uri]$Url
  if($uri.Scheme -ne 'http' -or $uri.Host -ne '127.0.0.1' -or $uri.Port -ne 3080 -or $uri.AbsolutePath -ne '/' -or $uri.UserInfo -or $uri.Fragment){throw 'Unexpected browser handoff URL.'}
  $chrome='C:\Program Files\Google\Chrome\Application\chrome.exe'
  if(!(Test-Path -LiteralPath $chrome)){throw 'Chrome executable missing.'}
  # Browser authentication stays enabled. Do not print or persist the launch token.
  Start-Process -FilePath $chrome -ArgumentList @('--profile-directory=Default',('--app="'+$Url+'"'))
  Write-Host 'DeepSeek Harness opened in Chrome.' -ForegroundColor Green
}
function Assert-GitReady {
  if(Test-Path (Join-Path $repo '.git\index.lock')){throw 'Git operation in progress. No source launch or build attempted.'}
  if((GitChecked @('branch','--show-current') | Select-Object -Last 1) -ne 'master'){throw 'Canonical Harness branch is master. No branch changed.'}
}
function Show-LaunchProgress([string]$Stage,[int]$Done,[int]$Total,[datetime]$Since,[string]$Detail=''){
  $elapsed=(Get-Date)-$Since
  $time='{0:00}:{1:00}:{2:00}' -f [math]::Floor($elapsed.TotalHours),$elapsed.Minutes,$elapsed.Seconds
  if($Total -gt 0){
    $filled=[int][math]::Floor(30*$Done/$Total)
    $bar=('#' * $filled)+('.' * (30-$filled))
    $label="[$bar] $Done/$Total stages"
    Write-Progress -Id 1 -Activity 'DeepSeek Harness startup' -Status "$Stage | $Done/$Total stages | $time elapsed" -PercentComplete ([int][math]::Floor(100*$Done/$Total))
  }else{
    $label='[Working]'
    Write-Progress -Id 1 -Activity 'DeepSeek Harness startup' -Status "$Stage | $time elapsed" -PercentComplete -1
  }
  Write-Host ("{0} {1} {2} | elapsed {3} | {4}" -f (Get-Date -Format HH:mm:ss),$label,$Stage,$time,$Detail) -ForegroundColor Cyan
}
function Show-ExistingSetup {
  $all=@(Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='powershell.exe' OR Name='cmd.exe'")
  $build=@($all|Where-Object {$_.CommandLine -match 'scripts[/\\]build\.ts.*--scope artifacts'}|Sort-Object CreationDate|Select-Object -First 1)
  $stage='Existing setup or startup';$done=0;$total=0;$since=$script:launchStarted;$detail='Waiting for the running operation to finish'
  if($build.Count){
    $since=[datetime]$build[0].CreationDate
    $ids=@([int]$build[0].ProcessId)
    do{$next=@($all|Where-Object {$ids -contains [int]$_.ParentProcessId -and $ids -notcontains [int]$_.ProcessId}|ForEach-Object {[int]$_.ProcessId});$ids+=$next}while($next.Count)
    $children=@($all|Where-Object {$ids -contains [int]$_.ProcessId -and $_.ProcessId -ne $build[0].ProcessId})
    $cmd=($children|ForEach-Object CommandLine)-join ' '
    $stage='Compiling repository artifacts'
    if($cmd -match 'build:web|vite.*build'){$stage='Web build';$done=7;$total=8}
    elseif($cmd -match 'bundle.*client|client.*bundle|--env\.DSH_BUILD_FACE\s+client'){$stage='Client bundle';$done=6;$total=8}
    elseif($cmd -match 'tsconfig\.client'){$stage='Client compiler';$done=5;$total=8}
    $cpu=@($children|ForEach-Object {Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue}|Measure-Object CPU -Sum)
    $detail="Detected $($children.Count) build processes; cumulative CPU $([math]::Round([double]$cpu.Sum,1))s. Stage count, not time remaining."
  }
  Show-LaunchProgress $stage $done $total $since $detail
}
function Invoke-CheckedPnpm([string[]]$A) {
  if(!(Test-Path -LiteralPath $runner)){throw 'S2 pnpm store guard missing; no fallback install.'}
  New-Item -ItemType Directory -Path $stampDir -Force|Out-Null
  $tag=Get-Date -Format yyyyMMdd-HHmmss-fff
  $out=Join-Path $stampDir "$tag.stdout.log";$err=Join-Path $stampDir "$tag.stderr.log"
  $argsLine='-NoProfile -File "'+$runner+'" -ProjectPath "'+$repo+'" '+($A -join ' ')
  $started=Get-Date
  $p=Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList $argsLine -WorkingDirectory $repo -NoNewWindow -PassThru -RedirectStandardOutput $out -RedirectStandardError $err
  $seen=0;$errSeen=0;$lastStatus=[datetime]::MinValue;$done=0;$total=0;$stage=($A -join ' ');$gates=@{}
  do{
    $lines=@(Get-Content -LiteralPath $out -ErrorAction SilentlyContinue)
    foreach($line in @($lines|Select-Object -Skip $seen)){
      Write-Host $line
      if($line -match 'running (\d+) gate\(s\)'){$total=[int]$Matches[1]}
      if($line -match 'run-gates: start (.+)'){$stage=$Matches[1]}
      if($line -match 'run-gates: PASS (.+?) \('){$gates[$Matches[1]]=$true;$done=$gates.Count}
    }
    $seen=$lines.Count
    $errors=@(Get-Content -LiteralPath $err -ErrorAction SilentlyContinue)
    foreach($line in @($errors|Select-Object -Skip $errSeen)){Write-Host $line -ForegroundColor Yellow};$errSeen=$errors.Count
    if(((Get-Date)-$lastStatus).TotalSeconds -ge 10){Show-LaunchProgress $stage $done $total $started "PID $($p.Id); live logs: $out";$lastStatus=Get-Date}
    $p.Refresh()
    if(!$p.HasExited){Start-Sleep -Seconds 2}
  }while(!$p.HasExited)
  Get-Content -LiteralPath $out -ErrorAction SilentlyContinue|Select-Object -Skip $seen|ForEach-Object {Write-Host $_}
  Get-Content -LiteralPath $err -ErrorAction SilentlyContinue|Select-Object -Skip $errSeen|ForEach-Object {Write-Host $_ -ForegroundColor Yellow}
  $p.WaitForExit()
  Write-Progress -Id 1 -Activity 'DeepSeek Harness startup' -Completed
  if($p.ExitCode -ne 0){throw ('Checked pnpm command failed: '+($A -join ' ')+'; logs: '+$out+' and '+$err)}
}
function Ensure-Build([bool]$force=$false) {
  Assert-GitReady
  $head=Get-Head
  $lockHash=(Get-FileHash -LiteralPath (Join-Path $repo 'pnpm-lock.yaml') -Algorithm SHA256).Hash
  $dirty=Get-TrackedChanges
  $dirtyFingerprint=''
  if($dirty.Count){$delta=(GitChecked @('diff','--binary','HEAD','--')) -join [Environment]::NewLine;$sha=[Security.Cryptography.SHA256]::Create();try{$dirtyFingerprint=[BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($delta))).Replace('-','')}finally{$sha.Dispose()}}
  $old=$null
  if(Test-Path -LiteralPath $stampPath){try{$old=Get-Content -LiteralPath $stampPath -Raw|ConvertFrom-Json}catch{}}
  $deps=if(Test-Path -LiteralPath $depPath){(Get-Content -LiteralPath $depPath -Raw).Trim()}else{''}
  $needInstall=($deps -ne $lockHash -or !(Test-Path -LiteralPath (Join-Path $repo 'node_modules\tsx\package.json')))
  $needBuild=($force -or $needInstall -or !$old -or $old.head -ne $head -or $old.lockHash -ne $lockHash -or $old.nodeRuntime -ne $node -or ([bool]$old.dirty -ne [bool]$dirty.Count) -or ($dirty.Count -gt 0 -and $old.dirtyFingerprint -ne $dirtyFingerprint) -or !(Test-Path -LiteralPath (Join-Path $repo 'apps\web\dist\index.html')))
  if(!$needBuild){Write-Host "Reusing verified source build $head";return}
  Assert-Idle
  New-Item -ItemType Directory -Path $stampDir -Force|Out-Null
  if($needInstall){
    Write-Host 'Installing pinned dependencies through S2 D: store guard'
    Invoke-CheckedPnpm @('install','--frozen-lockfile','--prefer-offline')
    [IO.File]::WriteAllText($depPath,$lockHash)
  }
  Write-Host "Building repository artifacts: $head"
  $env:DSH_GATE_CONCURRENCY='2'
  $env:DSH_GATE_FAIL_FAST='1'
  Invoke-CheckedPnpm @('run','build:artifacts')
  if((Get-Head) -ne $head){throw 'Source revision changed during build; no build stamp recorded.'}
  if(!(Test-Path -LiteralPath (Join-Path $repo 'apps\web\dist\index.html'))){throw 'Expected Web artifacts missing; no successful build stamp recorded.'}
  [ordered]@{head=$head;lockHash=$lockHash;nodeRuntime=$node;dirty=([bool]$dirty.Count);dirtyFingerprint=$dirtyFingerprint;builtAt=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -LiteralPath $stampPath -Encoding UTF8
  Write-Host 'Source artifact build PASS'
}
function Update-Source {
  Assert-GitReady
  Assert-Idle
  $remote=(GitChecked @('remote','get-url','upstream')|Select-Object -Last 1).Trim()
  if($remote -ne $official){throw 'Unexpected official upstream URL; no update applied.'}
  if((Get-TrackedChanges).Count){Write-Warning 'Local edits preserved. Upstream merge skipped; building current source.';return}
  $env:GIT_TERMINAL_PROMPT='0'
  Write-Host 'Checking official upstream master'
  try{GitChecked @('-c','http.lowSpeedTime=20','-c','http.lowSpeedLimit=1000','fetch','--no-tags','upstream','master')|Out-Host}
  catch{Write-Warning 'Upstream fetch unavailable. Keeping current source; no reset.';return}
  & $git -C $repo merge-base --is-ancestor HEAD upstream/master
  if($LASTEXITCODE -ne 0){Write-Warning 'Local commits or divergence preserved. Upstream merge skipped; building current source.';return}
  $before=Get-Head
  $target=(GitChecked @('rev-parse','upstream/master')|Select-Object -Last 1).Trim()
  if($before -ne $target){
    $backup=Join-Path $env:USERPROFILE ('.dsh\backups\s2-source-update-'+(Get-Date -Format yyyyMMdd-HHmmss))
    New-Item -ItemType Directory -Path $backup -Force|Out-Null
    foreach($n in @('s2-execution','CHANGELOG.md')){if(Test-Path -LiteralPath (Join-Path $repo $n)){Copy-Item -LiteralPath (Join-Path $repo $n) -Destination $backup -Recurse}}
    $before|Set-Content -LiteralPath (Join-Path $backup 'previous-head.txt')
    GitChecked @('merge','--ff-only','--no-stat','upstream/master')|Out-Host
    if((Get-Head) -ne $target){throw 'Upstream revision verification failed.'}
  }
  Write-Host ('Official source synchronized: '+(Get-Head))
}
$lock=$null
try{
  if($Mode -eq 'Status'){
    Write-Host "S2 Harness canonical repository: $repo"
    GitChecked @('status','--short','--branch','-uno')|Out-Host
    if(Test-Path -LiteralPath $stampPath){Get-Content -LiteralPath $stampPath}
    return
  }
  if($Mode -eq 'Web' -and (Open-ExistingWeb)){return}
  New-Item -ItemType Directory -Path $stampDir -Force|Out-Null
  # OS-enforced exclusive lock: released on exit/crash; leftover file does not block.
  try{$lock=[IO.File]::Open((Join-Path $stampDir 'launcher.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)}
  catch [IO.IOException]{Write-Host 'Harness is already starting. No duplicate setup started.';return}
  if($Mode -eq 'Web' -and (Open-ExistingWeb)){return}
  # Let the already-running pre-upgrade build finish rather than interrupt it.
  $script:launchStarted=Get-Date
  while((Get-LegacySetup) -or @(Get-SourceRuntime).Count){
    if($Mode -eq 'Web' -and (Open-ExistingWeb)){Write-Progress -Id 1 -Activity 'DeepSeek Harness startup' -Completed;return}
    Show-ExistingSetup
    Start-Sleep -Seconds 10
  }
  Write-Progress -Id 1 -Activity 'DeepSeek Harness startup' -Completed
  Assert-GitReady
  Write-Host "S2 Harness canonical repository: $repo"
  Write-Host ('Git revision: '+(Get-Head))
  switch($Mode){
    'Update' {Update-Source;Ensure-Build $false;return}
    'Build' {Ensure-Build $true;return}
    'DevWeb' {Update-Source;Ensure-Build $false;Invoke-CheckedPnpm @('run','dev:web','--skip-build','--port','3080');return}
    'Web' {
      Update-Source
      Ensure-Build $false
      $env:DSH_HOME=Join-Path $env:USERPROFILE '.dsh'
      Write-Host 'Launching canonical source Web at http://127.0.0.1:3080'
      Write-Host 'Starting Web runtime; Chrome will open automatically when startup is ready.'
      & $node --import tsx/esm $sourceEntry web --port 3080 --no-open | ForEach-Object {
        $line=[string]$_
        if($line -match '^dsh web:\s+(http://127\.0\.0\.1:3080/\?token=[A-Za-z0-9_-]+)$'){
          $loginUrl=$Matches[1]
          Open-S2ChromeApp $loginUrl
        } elseif($line -match '(?i)[?&]token='){
          Write-Host 'Web startup returned a protected login URL; token withheld.'
        } else {
          Write-Host $line
        }
      }
      if($LASTEXITCODE -ne 0){throw "Source Web exited $LASTEXITCODE"}
    }
  }
}catch{
  $message=$_.Exception.Message
  Write-Host ('Harness could not start: '+$message) -ForegroundColor Red
  try{New-Item -ItemType Directory -Path $stampDir -Force|Out-Null;Add-Content -LiteralPath (Join-Path $stampDir 'launcher-errors.log') -Value ((Get-Date -Format o)+' '+$message)}catch{}
  exit 1
}finally{if($lock){$lock.Dispose()}}
