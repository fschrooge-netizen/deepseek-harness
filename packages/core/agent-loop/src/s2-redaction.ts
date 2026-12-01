/** Conservative text redaction for S2 model-facing tool and memory boundaries.
 * This is not a sandbox or a substitute for keeping credentials out of tools.
 */
const marker = '[REDACTED]'
const patterns: readonly RegExp[] = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
  /\b(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g,
  /\bBearer[ \t]+[a-z0-9._~+\/=-]{8,}/gi,
  /((?:https?|postgres(?:ql)?|mysql|redis):\/\/[^:\s/@]+:)[^@\s/]+(@)/gi,
  new RegExp(String.raw`(["']?(?:[a-z0-9_-]+[_-])?(?:api[_-]?key|password|passwd|secret|access[_-]?token|`
    + String.raw`refresh[_-]?token|auth[_-]?token|client[_-]?secret|token|authorization)`
    + String.raw`["']?[ \t]*[:=][ \t]*)(\[REDACTED\]|"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;}\]]+)`, 'gi'),
]
export function redactS2Text(text: string): string {
  return patterns.reduce((value, pattern, index) => value.replace(pattern,
    (...args: string[]) => index === 3 ? args[1] + marker + args[2] : index === 4 ? args[1] + ((args[2]??'').startsWith('"') ? '"'+marker+'"' : (args[2]??'').startsWith("'") ? "'"+marker+"'" : marker) : marker), text)
}
export const containsS2Secret = (text: string): boolean => redactS2Text(text) !== text
