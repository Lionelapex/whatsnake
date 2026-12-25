/// <reference types="vite/client" />
import { createBackend } from './createBackend'
import { indexedDbPhotoStore } from './photoStore'
import { safeStorage } from './storage'

/**
 * Sign-in, scan history and admin numbers. Without VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY,
 * `isConfigured` is false and every call answers "not_configured" (or null / false) without a request.
 */
const backend = createBackend({
  url: import.meta.env.VITE_SUPABASE_URL,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  store: safeStorage(),
  photoStore: indexedDbPhotoStore(),
  loadSupabase: () => import('@supabase/supabase-js'),
  fetch: (input, init) => fetch(input, init),
  isOnline: () => navigator.onLine,
  currentUrl: () => location.href,
})

if (backend.isConfigured && typeof window !== 'undefined') {
  const sendWaiting = () => {
    void backend.flushQueue()
    void backend.flushPhotos()
  }
  window.addEventListener('online', sendWaiting)
  sendWaiting()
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
  sharePhoto,
  sharedPhotoCount,
  withdrawMyPhotos,
  flushPhotos,
  speciesNear,
  isAdmin,
  admin,
  helpers,
} = backend

export { FREE_SCANS, countFreeScan, freeScansUsed, scanAllowance, type ScanAllowance } from './scanLimit'
export type * from './types'
export type * from './helpers'
