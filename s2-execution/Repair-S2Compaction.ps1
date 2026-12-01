# Apply narrowly scoped S2 compaction safeguards; preserve existing source.
$ErrorActionPreference='Stop'
$r='D:\dev\deepseek-harness'
$stamp=Get-Date -Format yyyyMMdd-HHmmss
$backup=Join-Path $HOME ".dsh\backups\compaction-$stamp"
New-Item -ItemType Directory -Path $backup -Force|Out-Null
$enc=New-Object System.Text.UTF8Encoding($false)
function Replace-One([string]$s,[string]$old,[string]$new){
 if(([regex]::Matches($s,[regex]::Escape($old))).Count -ne 1){throw "Expected one source anchor: $old"}
 return $s.Replace($old,$new)
}
$p=Join-Path $r 'packages\compaction\compaction-basic\src\index.ts'
$t=Join-Path $r 'packages\compaction\compaction-basic\tests\compaction-loop-repro.spec.ts'
$src=[IO.File]::ReadAllText($p).Replace([string]([char]13+[string][char]10),[string][char]10)
$test=[IO.File]::ReadAllText($t).Replace([string]([char]13+[string][char]10),[string][char]10)
$nl=[string][char]10
$changes=@{}
if($src -notmatch 's2PressureFailedThisTurn'){
 $src=Replace-One $src '  private readonly overflowRetries = new WeakMap<Agent, number>()' ('  private readonly overflowRetries = new WeakMap<Agent, number>()'+$nl+'  private readonly s2PressureFailedThisTurn = new WeakSet<Agent>()')
 $src=Replace-One $src "      if (!signal.aborted) {" "      if (!signal.aborted && !this.s2PressureFailedThisTurn.has(agent)) {"
 $anchor = '          ctx.logger.warn(' + [char]96 + 'step compaction failed:'
 $src=Replace-One $src $anchor ('          this.s2PressureFailedThisTurn.add(agent)'+$nl+$anchor)
 $src=Replace-One $src "      if (status === 'idle') this.overflowRetries.delete(agent)" ("      if (status === 'idle') {"+$nl+"        this.overflowRetries.delete(agent)"+$nl+"        this.s2PressureFailedThisTurn.delete(agent)"+$nl+"      }")
 $anchor='      result = await this.compactRegion(range.start, range.end, agent, signal)'
 $guard=@'
      // S2: do not spend a model call summarizing tiny pressure-only spans.
      // Overflow recovery and explicit model switches retain their original behavior.
      if (!requireBelowThreshold) {
        const startIndex = measurement.nodes.findIndex(node => node.seq === range.start)
        const endIndex = measurement.nodes.findIndex(node => node.seq === range.end)
        const rangeTokens = startIndex >= 0 && endIndex >= startIndex
          ? measurement.nodes.slice(startIndex, endIndex + 1).reduce((sum, node) => sum + node.tokens, 0)
          : 0
        const usefulMinimum = Math.min(512, Math.max(1, Math.floor(info.context.contextWindow / 16)))
        if (rangeTokens < usefulMinimum) return result
      }
'@
 $src=Replace-One $src $anchor ($guard+$nl+$anchor)
 $changes[$p]=$src
}
if($test -notmatch 'S2 suppresses repeated pressure failures'){
 $test=Replace-One $test "import { describe, expect, it } from 'vitest'" "import { describe, expect, it, vi } from 'vitest'"
 $anchor="  it('runs automatic pressure between the completed tool step and the next step', async () => {"
 $new=@'
  it('S2 suppresses repeated pressure failures until the next idle boundary', async () => {
    const { ctx, compact } = await harness(8)
    const probe = vi.spyOn(compact, 'compactIfNeeded').mockRejectedValue(new Error('summary is not smaller than the shadowed content'))
    try {
      const agent = await ctx.agentLoop.create(brandString<SessionId>('s2-pressure-failure'), { provider: 'mock', model: 'mock' })
      agent.followup(createUserMessage({ content: [{ type: 'text', text: 'multi-step task' }], source: { kind: 'user' } }))
      await waitForIdle(ctx, agent)
      expect(probe).toHaveBeenCalledTimes(1)
      agent.followup(createUserMessage({ content: [{ type: 'text', text: 'new turn' }], source: { kind: 'user' } }))
      await waitForIdle(ctx, agent)
      expect(probe).toHaveBeenCalledTimes(2)
    } finally {
      probe.mockRestore()
      await ctx.fiber.dispose()
    }
  })

'@
 $test=Replace-One $test $anchor ($new+$nl+$anchor)
 $changes[$t]=$test
}
# Use the actual Web preset configuration, without changing global defaults or permissions.
$presets=Join-Path $r 'packages\bundle\web-app\presets'
foreach($name in @('standard','ptc','minimal','cordis')){
 $path=Join-Path $presets "$name.patch.yml"
 if(!(Test-Path $path)){continue}
 $text=[IO.File]::ReadAllText($path).Replace([string]([char]13+[string][char]10),$nl)
 if($text -match '# S2 bounded compaction policy'){continue}
 $pattern="(?m)^([ ]*)name: '@deepseek-ai/dsh-compaction-basic'$"
 $hits=[regex]::Matches($text,$pattern)
 if($hits.Count -ne 1){throw "Expected exactly one compaction declaration in $name"}
 $indent=$hits[0].Groups[1].Value
 $lines=@(
 '# S2 bounded compaction policy',
 'config:',
 '  thresholdRatio: 0.8',
 '  headroomTokens: 8192',
 '  maxTokens: 2048',
 '  compactionRetries: 0',
 '  maxOverflowRetries: 1',
 '  modelPolicies:',
 '    - provider: s2-ollama',
 '      model: qwen3.5:4b',
 '      headroomTokens: 1024',
 '      maxTokens: 512',
 '    - provider: s2-ollama',
 '      model: qwen3.5:2b',
 '      headroomTokens: 1024',
 '      maxTokens: 512'
 )
 $end=$hits[0].Index+$hits[0].Length
 $text=$text.Insert($end,$nl+(($lines|ForEach-Object {$indent+$_})-join $nl))
 $changes[$path]=$text
}
foreach($file in $changes.Keys){
 $relative=$file.Substring($r.Length+1);$dest=Join-Path $backup $relative
 New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force|Out-Null
 Copy-Item -LiteralPath $file -Destination $dest
 [IO.File]::WriteAllText($file,$changes[$file],$enc)
 Write-Host "Patched $relative"
}
Write-Host "Backup: $backup"
Write-Host 'Run targeted Vitest and inspect git diff before restarting the source runtime.'
