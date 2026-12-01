import { describe,expect,it } from 'vitest'
import { s2FailureCategory } from '../src/s2-failure-signature.ts'
describe('S2 repeated failure categories',()=>{
  it.each([
    ['denied: requested access to the resource is denied\n[exit code: 1]','registry-auth'],
    ['Cannot connect to the Docker daemon\n[exit code: 1]','docker-unavailable'],
    ['Dirty repository; preserve changes\n[exit code: 2]','source-dirty'],
    ['ECONNRESET\n[exit code: 1]','network-timeout'],
    ['HTTP 429\n[exit code: 1]','provider-rate-limit'],
    ['bash: foo: command not found\n[exit code: 127]','dependency-missing'],
    ['manifest unknown\n[exit code: 1]','registry-manifest'],
  ])('classifies a known nonzero shell outcome %#',(text,category)=>expect(s2FailureCategory(text,false)).toBe(category))
  it('does not treat ordinary successful output or unrelated failures as repeated categories',()=>{
    expect(s2FailureCategory('documentation: command not found',false)).toBeUndefined()
    expect(s2FailureCategory('unrelated failure [exit code: 2]',false)).toBeUndefined()
    expect(s2FailureCategory('connection refused',true)).toBe('network-timeout')
  })
})
