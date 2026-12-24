import { describe, expect, it } from 'vitest'
import { countFreeScan, FREE_SCANS, freeScansUsed, scanAllowance } from './scanLimit'
import { safeStorage } from './storage'

const blocked = () => {
  throw new Error('blocked')
}

describe('free scans', () => {
  it('allows 3 scans, then asks to sign in', () => {
    const store = safeStorage(blocked)
    const allowance = () => scanAllowance({ used: freeScansUsed(store), signedIn: false, signInAvailable: true })
    const seen = []
    for (let i = 0; i < 4; i++) {
      seen.push(allowance())
      countFreeScan(store)
    }
    expect(FREE_SCANS).toBe(3)
    expect(seen).toEqual([
      { allowed: true, remaining: 3 },
      { allowed: true, remaining: 2 },
      { allowed: true, remaining: 1 },
      { allowed: false, remaining: 0 },
    ])
    expect(allowance()).toEqual({ allowed: false, remaining: 0 })
  })

  it('has no limit when signed in, or when sign-in is not set up', () => {
    const none = { allowed: true, remaining: null }
    expect(scanAllowance({ used: 99, signedIn: true, signInAvailable: true })).toEqual(none)
    expect(scanAllowance({ used: 99, signedIn: false, signInAvailable: false })).toEqual(none)
  })

  it.each(['abc', '-5', '1.5', '', 'Infinity'])('treats a damaged count (%j) as 0', (value) => {
    const store = safeStorage(blocked)
    store.setItem('snakeid.freeScansUsed', value)
    expect(freeScansUsed(store)).toBe(0)
  })
})
