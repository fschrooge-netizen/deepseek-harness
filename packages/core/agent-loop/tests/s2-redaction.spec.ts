import { describe,expect,it } from 'vitest'
import { containsS2Secret,redactS2Text } from '../src/s2-redaction.ts'
describe('S2 text redaction',()=>{
  it.each([
    'Authorization: Bearer fixture.abcdefghijklmnop',
    'GITHUB_TOKEN=fixture-credential',
    '{"password":"short-value"}',
    'postgresql://app:fixture-password@localhost/db',
    '-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----',
    'ghp_'+'a'.repeat(36),
    'github_pat_'+'b'.repeat(40),
    'sk-proj-'+'c'.repeat(30),
  ])('redacts synthetic case %#',(value)=>{
    expect(containsS2Secret(value)).toBe(true)
    expect(redactS2Text(value)).not.toContain('fixture')
    expect(redactS2Text(value)).toContain('[REDACTED]')
  })
  it('is idempotent and preserves JSON string syntax',()=>{
    const raw='{"password":"fixture-secret"}'
    const sanitized=redactS2Text(raw)
    expect(JSON.parse(sanitized).password).toBe('[REDACTED]')
    expect(redactS2Text(sanitized)).toBe(sanitized)
    const header=redactS2Text('Authorization: Bearer fixture.abcdefghijklmnop')
    expect(redactS2Text(header)).toBe(header)
  })
  it('preserves ordinary output, SHA and token counts',()=>{
    const text='commit '+ 'a'.repeat(40)+'\ninputTokens: 12345\n[exit code: 1]'
    expect(redactS2Text(text)).toBe(text)
  })
})
