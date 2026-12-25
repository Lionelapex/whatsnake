import type { Guess } from './types'

/** Checks kept on this phone only. The small picture never leaves the device. */
export interface Check {
  id: string
  at: number
  thumb: string
  guesses: Guess[]
  scanId?: string
  feedback?: 'right' | 'wrong' | 'unsure'
  /** What the person said it really was, when the answer was wrong. */
  actual?: string
  /** Set when the person chose to share this photo. */
  shared?: 'sent' | 'queued'
}

const KEY = 'checks.v1'
const MAX = 20

export function listChecks(): Check[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function save(list: Check[]) {
  // Storage can be full or blocked. History is a nicety, so drop old entries and never fail a check.
  for (let n = Math.min(list.length, MAX); n >= 0; n -= 5) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, n)))
      return
    } catch {
      /* try again with fewer */
    }
  }
}

export const addCheck = (c: Check) => save([c, ...listChecks()])
export const updateCheck = (id: string, patch: Partial<Check>) =>
  save(listChecks().map((c) => (c.id === id ? { ...c, ...patch } : c)))
export const removeCheck = (id: string) => save(listChecks().filter((c) => c.id !== id))
export const clearChecks = () => save([])
