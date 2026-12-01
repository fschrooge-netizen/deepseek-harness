/** Local, deterministic metadata-only skill discovery. */
import { isModelInvocable, type SkillSummary } from '@deepseek-ai/dsh-skill'

const stopWords = new Set(['a', 'an', 'the', 'to', 'for', 'of', 'and', 'or', 'with', 'in', 'on', 'i', 'want', 'need', 'please', 'use', 'using'])

function terms(value: string): string[] {
  return [...new Set(value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter(term => !stopWords.has(term))
}

/** Rank only model-invocable, non-excluded skills; never load instruction bodies. */
export function searchSkills(
  skills: readonly SkillSummary[], query: string, excluded: ReadonlySet<string>, limit = 8,
): { total: number; matches: SkillSummary[] } {
  const tokens = terms(query)
  const normalized = query.trim().toLowerCase()
  const ranked = skills.filter(skill => isModelInvocable(skill) && !excluded.has(skill.name)).map((skill) => {
    const names = new Set(terms(skill.name))
    const descriptions = new Set(terms(skill.description))
    const hints = new Set(terms(skill.whenToUse ?? ''))
    const score = (normalized === skill.name ? 100 : 0) + tokens.reduce((sum, term) =>
      sum + (names.has(term) ? 8 : 0) + (descriptions.has(term) ? 2 : 0) + (hints.has(term) ? 1 : 0), 0)
    return { skill, score }
  }).filter(row => row.score > 0)
  ranked.sort((a, b) => b.score - a.score || a.skill.name.localeCompare(b.skill.name, 'en'))
  return { total: ranked.length, matches: ranked.slice(0, limit).map(row => row.skill) }
}
