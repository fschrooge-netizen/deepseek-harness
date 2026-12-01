/** Stable, non-secret categories for repeated failures; never a retry/stop gate. */
const categories: readonly [string,RegExp][] = [
  ['registry-auth', /(?:unauthorized|authentication required|denied: requested access|credential helper|gpg:|pass not initialized)/i],
  ['docker-unavailable', /(?:cannot connect to the docker daemon|docker daemon is not running|docker API unavailable|error during connect)/i],
  ['source-dirty', /(?:dirty repository|working tree.*not clean|uncommitted changes)/i],
  ['network-timeout', /(?:connection timed out|ETIMEDOUT|ECONNRESET|connection refused|network is unreachable)/i],
  ['provider-rate-limit', /(?:rate limit exceeded|too many requests|HTTP 429|status 429)/i],
  ['dependency-missing', /(?:command not found|module not found|cannot find module|No module named)/i],
  ['registry-manifest', /(?:manifest unknown|manifest_unknown|registry manifest lookup failed)/i],
]
export function s2FailureCategory(text:string,isError:boolean):string|undefined{
  if(!isError&&!/\[exit code: [1-9]\d*\]|\[timed out after \d+ms\]/.test(text))return undefined
  return categories.find(([,pattern])=>pattern.test(text))?.[0]
}
