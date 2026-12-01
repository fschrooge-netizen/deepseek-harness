$ErrorActionPreference='Stop'
$r='D:\dev\deepseek-harness'
$backup=Join-Path $HOME '.dsh\backups\compaction-20261126-222700'
$enc=New-Object System.Text.UTF8Encoding($false)
$nl=[string][char]10
function Norm($s){$s.Replace([string]([char]13+[string][char]10),$nl)}
function Rep($s,$old,$new){if(([regex]::Matches($s,[regex]::Escape($old))).Count -ne 1){throw "Anchor mismatch: $old"};$s.Replace($old,$new)}
$rel='packages\compaction\compaction-basic\src\index.ts'
$p=Join-Path $r $rel
$src=Norm ([IO.File]::ReadAllText((Join-Path $backup $rel)))
if((Get-Content $p -Raw) -notmatch 's2PressureFailedThisTurn'){throw 'Expected prior S2 patch missing; no source overwritten.'}
$src=Rep $src '  private readonly overflowRetries = new WeakMap<Agent, number>()' ('  private readonly overflowRetries = new WeakMap<Agent, number>()'+$nl+'  private readonly s2PressureFailure = new WeakMap<Agent, { targetKey: string; rangeTokens: number }>()')
$src=Rep $src "      if (status === 'idle') this.overflowRetries.delete(agent)" ("      if (status === 'idle') {"+$nl+"        this.overflowRetries.delete(agent)"+$nl+"        this.s2PressureFailure.delete(agent)"+$nl+"      }")
$old='      result = await this.compactRegion(range.start, range.end, agent, signal)'
$new=@'
      // S2: avoid summarizing tiny pressure-only spans or retrying a failed
      // span on every tool step. Retry when substantially more history exists.
      // Explicit model switches and actual overflow recovery remain intact.
      if (!requireBelowThreshold) {
        const startIndex = measurement.nodes.findIndex(node => node.seq === range.start)
        const endIndex = measurement.nodes.findIndex(node => node.seq === range.end)
        const rangeTokens = startIndex >= 0 && endIndex >= startIndex
          ? measurement.nodes.slice(startIndex, endIndex + 1).reduce((sum, node) => sum + node.tokens, 0)
          : 0
        const usefulMinimum = Math.min(512, Math.max(1, Math.floor(info.context.contextWindow / 16)))
        if (rangeTokens < usefulMinimum) return result
        const prior = this.s2PressureFailure.get(agent)
        const retryGrowth = Math.min(2048, Math.max(8, Math.floor(info.context.contextWindow / 64)))
        if (prior?.targetKey === targetKey && rangeTokens < prior.rangeTokens + retryGrowth) return result
        try {
          result = await this.compactRegion(range.start, range.end, agent, signal)
          this.s2PressureFailure.delete(agent)
        } catch (error) {
          if (!signal.aborted) this.s2PressureFailure.set(agent, { targetKey, rangeTokens })
          throw error
        }
      } else {
        result = await this.compactRegion(range.start, range.end, agent, signal)
      }
'@
$src=Rep $src $old $new
$rel2='packages\compaction\compaction-basic\tests\compaction-loop-repro.spec.ts'
$t=Join-Path $r $rel2
$test=Norm ([IO.File]::ReadAllText((Join-Path $backup $rel2)))
if((Get-Content $t -Raw) -notmatch 'S2 suppresses repeated pressure failures'){throw 'Expected prior S2 test missing.'}
$test=Rep $test "import { describe, expect, it } from 'vitest'" "import { describe, expect, it, vi } from 'vitest'"
$test=Rep $test 'constructor(private toolSteps: number) {' 'constructor(private toolSteps: number, private window = 400) {'
$test=Rep $test 'context: { contextWindow: 400 },' 'context: { contextWindow: this.window },'
$test=Rep $test 'async function harness(toolSteps: number):' 'async function harness(toolSteps: number, window = 400, threshold = 0.5):'
$test=Rep $test "new StepwiseToolAdapter(toolSteps)" "new StepwiseToolAdapter(toolSteps, window)"
$test=Rep $test '    thresholdRatio: 0.5,' '    thresholdRatio: threshold,'
$anchor="  it('runs automatic pressure between the completed tool step and the next step', async () => {"
$new=@'
  it('S2 backs off a failed summary until meaningful additional history exists', async () => {
    const { ctx, compact } = await harness(8, 131072, 0.02)
    const probe = vi.spyOn(compact, 'summarize').mockRejectedValue(new Error('summarization produced no text summary content'))
    try {
      const agent = await ctx.agentLoop.create(brandString<SessionId>('s2-pressure-backoff'), { provider: 'mock', model: 'mock' })
      agent.followup(createUserMessage({ content: [{ type: 'text', text: 'large historical input '.repeat(3000) }], source: { kind: 'user' } }))
      await waitForIdle(ctx, agent)
      expect(probe).toHaveBeenCalledTimes(1)
      expect(agent.session.snapshotEvents().at(-1)).toMatchObject({ type: 'turn/end', data: { reason: { kind: 'completed' } } })
    } finally {
      probe.mockRestore()
      await ctx.fiber.dispose()
    }
  })

'@
$test=Rep $test $anchor ($new+$nl+$anchor)
[IO.File]::WriteAllText($p,$src,$enc)
[IO.File]::WriteAllText($t,$test,$enc)
Write-Host 'Adaptive compaction backoff installed. Original backup remains intact.'
