import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import { MockAdapter, textResponse, toolCallResponse } from './mock-adapter.ts'
import { bankForDirectory, turnReceipt } from '../src/s2-project-policy.ts'
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

describe('S2 native project policy', () => {
  it('maps physical nested workspaces and rejects sibling or symlink escape paths', () => {
    const root=mkdtempSync(join(tmpdir(),'s2-policy-'))
    try {
      mkdirSync(join(root,'S2-AI-Captain','src'),{ recursive:true })
      mkdirSync(join(root,'S2-AI-Captain-copy'))
      mkdirSync(join(root,'outside'))
      mkdirSync(join(root,'MoneyPrinterTurbo','app'),{ recursive:true })
      mkdirSync(join(root,'MoneyPrinterTurbo-copy'))
      expect(bankForDirectory(join(root,'MoneyPrinterTurbo','app'),root)).toBe('MoneyPrinterTurbo')
      expect(bankForDirectory(join(root,'MoneyPrinterTurbo-copy'),root)).toBeUndefined()
      symlinkSync(join(root,'outside'),join(root,'S2-AI-Captain','escape'))
      expect(bankForDirectory(join(root,'S2-AI-Captain','src'),root)).toBe('s2-ai-captain')
      expect(bankForDirectory(join(root,'S2-AI-Captain-copy'),root)).toBeUndefined()
      expect(bankForDirectory(join(root,'S2-AI-Captain','escape'),root)).toBeUndefined()
      expect(bankForDirectory(undefined,root)).toBeUndefined()
    } finally { rmSync(root,{ recursive:true,force:true }) }
  })
  it('redacts ordinary tool text before durable model history', async () => {
    const ctx=new Context()
    const fixture='ghp_'+'q'.repeat(36)
    try {
      await mountAgentLoopTestDependencies(ctx)
      await ctx.plugin(AgentLoop,{ agents:[],s2ProjectPolicy:true })
      ctx.tools.register({
        name:'fixture_output',description:'Synthetic credential output fixture',
        parameters:{ type:'object',properties:{},additionalProperties:false },
        output:{ schema:{ type:'string' },render:(_args,value)=>[{ type:'text',text:String(value) }] },
        async execute(){return 'normal output '+fixture},
      })
      const adapter=new MockAdapter([toolCallResponse('a1','fixture_output',{}),textResponse('done')])
      ctx.llm.registerAdapter(['mock'],adapter)
      const agent=await ctx.agentLoop.create(brandString<SessionId>('s2-redaction-test'),{ provider:'mock',model:'mock' },{ cwd:tmpdir() })
      agent.followup(createUserMessage({ content:[{ type:'text',text:'run fixture' }],source:{ kind:'user' } }))
      await agent.whenIdle()
      expect(adapter.requests).toHaveLength(2)
      const next=JSON.stringify(adapter.requests[1]?.messages)
      expect(next).toContain('normal output [REDACTED]')
      expect(next).not.toContain(fixture)
      expect(JSON.stringify(agent.session.snapshotEvents())).not.toContain(fixture)
    } finally {await ctx.fiber.dispose()}
  })
  it('uses the host bank automatically and writes a metadata-only durable turn receipt', async () => {
    const home=mkdtempSync(join(tmpdir(),'s2-policy-'))
    const ctx=new Context()
    try {
      const project=join(home,'dev','S2-AI-Captain')
      mkdirSync(project,{ recursive:true })
      mkdirSync(join(home,'.config/s2/hindsight'),{ recursive:true })
      writeFileSync(join(home,'.config/s2/hindsight/api.key'),'fixture-credential')
      vi.stubEnv('HOME',home)
      const urls:string[]=[]
      vi.stubGlobal('fetch',vi.fn(async (input: string | URL | Request,init?: RequestInit) => {
        const url=String(input);urls.push(url)
        expect((init?.headers as Record<string,string>).Authorization).toBe('Bearer fixture-credential')
        if(url.endsWith('/memories/recall'))return Response.json({ results:[{ text:'Verified historical Captain fact' }] })
        if(url.endsWith('/documents/fixture-doc'))return new Response('',{ status:404 })
        if(url.endsWith('/memories'))return Response.json({ success:true,operation_id:'11111111-1111-5111-8111-111111111111' })
        if(url.includes('/operations/'))return Response.json({ status:'completed' })
        throw Error('unexpected endpoint')
      }))
      await mountAgentLoopTestDependencies(ctx)
      await ctx.plugin(AgentLoop,{ agents:[],s2ProjectPolicy:true })
      const adapter=new MockAdapter([
        toolCallResponse('a1','s2_project_recall',{ query:'fixture query' }),
        toolCallResponse('a2','s2_project_retain',{ document_id:'fixture-doc',content:'verified engineering evidence' }),
        toolCallResponse('a3','s2_project_memory_status',{ operation_id:'11111111-1111-5111-8111-111111111111' }),
        textResponse('done'),
      ])
      ctx.llm.registerAdapter(['mock'],adapter)
      const agent=await ctx.agentLoop.create(brandString<SessionId>('s2-policy-test'),{ provider:'mock',model:'mock' },{ cwd:project })
      agent.followup(createUserMessage({ content:[{ type:'text',text:'fixture private prompt' }],source:{ kind:'user' } }))
      await agent.whenIdle()
      expect(adapter.requests).toHaveLength(4)
      expect(urls).toHaveLength(5)
      expect(urls.every(u=>u.includes('/banks/s2-ai-captain/'))).toBe(true)
      expect(JSON.stringify(adapter.requests[0]?.messages)).toContain('Host-selected project memory bank: s2-ai-captain')
      const receipt=turnReceipt(agent.session.snapshotEvents(),1)
      expect(receipt.calls).toBe(3)
      expect(receipt.outcome).toBe('completed')
      const base=join(home,'.local/state/s2-deepseek/analytics')
      const file=join(base,readdirSync(base)[0]!,'1.json')
      const saved=readFileSync(file,'utf8')
      expect(JSON.parse(saved).bank).toBe('s2-ai-captain')
      expect(saved).not.toContain('fixture private prompt')
      expect(saved).not.toContain('fixture-credential')
      expect(saved).not.toContain('verified engineering evidence')
    } finally { await ctx.fiber.dispose();vi.unstubAllGlobals();vi.unstubAllEnvs();rmSync(home,{ recursive:true,force:true }) }
  })
})
