import { safeStorage, type KeyValueStore } from './storage'

/**
 * Free scans before we ask people to sign in. Counted on the device, so clearing the browser resets it.
 * That is fine: recognition runs on the phone and costs nothing. This is a nudge, not a lock.
 * Emergency help and safety advice must never depend on it.
 */
export const FREE_SCANS = 3
const KEY = 'snakeid.freeScansUsed'

const defaultStore = safeStorage()

export function freeScansUsed(store: KeyValueStore = defaultStore): number {
  const n = Number(store.getItem(KEY))
  return Number.isInteger(n) && n > 0 ? n : 0
}

/** Call once per completed scan while signed out. Returns the new count. */
export function countFreeScan(store: KeyValueStore = defaultStore): number {
  const used = freeScansUsed(store) + 1
  store.setItem(KEY, String(used))
  return used
}

export type ScanAllowance = { allowed: boolean; /** null = no limit */ remaining: number | null }

export function scanAllowance(state: {
  used: number
  signedIn: boolean
  /** Pass `isConfigured`. Without sign-in there is no way past the limit, so there is no limit. */
  signInAvailable: boolean
}): ScanAllowance {
  if (state.signedIn || !state.signInAvailable) return { allowed: true, remaining: null }
  const remaining = Math.max(0, FREE_SCANS - state.used)
  return { allowed: remaining > 0, remaining }
}
