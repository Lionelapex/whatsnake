/** That the person agreed to the terms, and when. Kept on this phone. */
export interface Agreement {
  version: string
  at: string
}

/** Change this whenever the meaning of the terms changes. Everyone is then asked again. */
export const TERMS_VERSION = '2026-12-25'
const KEY = 'agreement.v1'
let memory: Agreement | null = null // used when the browser blocks storage

export function parseAgreement(raw: string | null): Agreement | null {
  try {
    const c = JSON.parse(raw ?? 'null')
    return c && c.version === TERMS_VERSION && typeof c.at === 'string' ? c : null
  } catch {
    return null
  }
}

/** null = not agreed yet, or only to older terms. No photo is checked or sent then. */
export function agreement(): Agreement | null {
  try {
    return parseAgreement(localStorage.getItem(KEY)) ?? memory
  } catch {
    return memory
  }
}

export function agree(): Agreement {
  memory = { version: TERMS_VERSION, at: new Date().toISOString() }
  try {
    localStorage.setItem(KEY, JSON.stringify(memory))
  } catch { /* it then lasts until the app is closed */ }
  return memory
}
