import type { Danger, Guess } from './types'

/** How the result screen should speak. Pure, so the safety rules can be tested. */
export interface Thresholds {
  /** Top share at or above this reads "very likely". */
  confident: number
  /** Top share below this reads "not sure". */
  likely: number
  /** Summed share of dangerous snakes at or above this triggers the warning. */
  danger: number
}

export interface Verdict {
  certainty: 'confident' | 'likely' | 'unsure'
  /** The best guess, or null when there is no animal in the photo. */
  top: Guess | null
  /** Most likely dangerous snake, set when the warning must lead the screen. */
  warnAbout: Guess | null
  /** The rows to show, including any dangerous snake that would otherwise be cut off. */
  rows: Guess[]
  dangerShare: number
}

export const NO_ANIMAL = 'group:other'
/** A snake the model has not learned to name. Never presented as an answer. */
export const STRANGER = 'group:other-snake'
/** A dangerous snake with at least this share is always listed, however low it ranks. */
const ALWAYS_LIST = 0.03

export function decide(all: Guess[], t: Thresholds, dangerOf: (id: string) => Danger): Verdict {
  const sorted = all.slice().sort((a, b) => b.p - a.p)
  const top = sorted[0]
  const risky = sorted.filter((g) => {
    const d = dangerOf(g.id)
    return !g.id.startsWith('group:') && (d === 'deadly' || d === 'dangerous')
  })
  const dangerShare = risky.reduce((sum, g) => sum + g.p, 0)
  const warnAbout = dangerShare >= t.danger ? (risky[0] ?? null) : null

  const rows = sorted.slice(0, 3)
  for (const g of risky.slice(0, 2)) if (g.p >= ALWAYS_LIST && !rows.includes(g)) rows.push(g)

  const certainty = top.id === STRANGER ? 'unsure' : top.p >= t.confident ? 'confident' : top.p >= t.likely ? 'likely' : 'unsure'
  const noAnimal = top.id === NO_ANIMAL && !warnAbout && certainty !== 'unsure'
  return { certainty, top: noAnimal ? null : top, warnAbout, rows, dangerShare }
}

export function softmax(logits: ArrayLike<number>, temperature: number): number[] {
  let max = -Infinity
  for (let i = 0; i < logits.length; i++) max = Math.max(max, logits[i])
  const e = Array.from(logits, (v) => Math.exp((v - max) / temperature))
  const sum = e.reduce((a, b) => a + b, 0)
  return e.map((v) => v / sum)
}

/** 99.7% must not be shown as certainty, and a listed option is never "0%". */
export function percent(p: number): string {
  if (p >= 0.99) return '99%'
  if (p < 0.01) return 'under 1%'
  return `${Math.round(p * 100)}%`
}
