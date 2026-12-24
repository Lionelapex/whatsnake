/// <reference types="vite/client" />
import { createBackend } from './createBackend'
import { safeStorage } from './storage'

/**
 * Sign-in, scan history and admin numbers. Without VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY,
 * `isConfigured` is false and every call answers "not_configured" (or null / false) without a request.
 */
const backend = createBackend({
  url: import.meta.env.VITE_SUPABASE_URL,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  store: safeStorage(),
  loadSupabase: () => import('@supabase/supabase-js'),
  fetch: (input, init) => fetch(input, init),
  isOnline: () => navigator.onLine,
  currentUrl: () => location.href,
})

if (backend.isConfigured && typeof window !== 'undefined') {
  window.addEventListener('online', () => void backend.flushQueue())
  void backend.flushQueue()
}

export const {
  isConfigured,
  getSession,
  onAuthChange,
  signInWithGoogle,
  signOut,
  deleteAccount,
  recordScan,
  flushQueue,
  listMyScans,
  deleteScan,
  setFeedback,
  isAdmin,
  admin,
} = backend

export { FREE_SCANS, countFreeScan, freeScansUsed, scanAllowance, type ScanAllowance } from './scanLimit'
export type * from './types'
