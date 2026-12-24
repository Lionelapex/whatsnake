/** Shapes shared by the backend wrapper and the screens that use it. */

export type FailReason =
  /** The site was built without Supabase settings. */
  | 'not_configured'
  | 'not_signed_in'
  | 'offline'
  | 'rate_limited'
  /** Signed in, but not allowed (for example not an admin). */
  | 'forbidden'
  /** The server refused the data. */
  | 'invalid'
  | 'not_found'
  | 'unknown'

/** `message` is technical, for logs. Choose what to show from `reason`. */
export type Failure = { ok: false; reason: FailReason; message: string }
export type Result<T> = { ok: true; data: T } | Failure

export type BackendSession = {
  userId: string
  displayName: string | null
  /** For showing "signed in as" on this device. Not copied to our own tables. */
  email: string | null
}

export type ScanSource = 'camera' | 'upload'
export type Feedback = 'right' | 'wrong' | 'unsure'
/** `p` is a probability from 0 to 1. */
export type ScanResult = { id: string; p: number }

export type NewScan = {
  /** Any order; the best 5 are kept. */
  results: ScanResult[]
  /** True if a dangerous species had a meaningful share. */
  dangerFlag: boolean
  source: ScanSource
  modelVersion: string
}

export type ScanRecord = {
  id: string
  createdAt: string
  topClassId: string
  topProbability: number
  results: ScanResult[]
  dangerFlag: boolean
  source: ScanSource
  modelVersion: string
  feedback: Feedback | null
  suggestedClassId: string | null
}

/** "queued": saved on this device, sent when there is a connection. */
export type RecordedScan = { id: string; status: 'sent' | 'queued' }

/** Days are South African. "7d" is today and the 6 days before. Shares are 0 to 1, null with nothing to divide by. */
export type AdminOverview = {
  usersTotal: number
  usersNewToday: number
  usersNew7d: number
  usersNew30d: number
  usersActive7d: number
  usersActive30d: number
  scansTotal: number
  scans7d: number
  scansAnonymous: number
  scansSignedIn: number
  scansDangerous: number
  shareDangerous: number | null
  scansWithFeedback: number
  scansWrong: number
  /** Of the scans with feedback, not of all scans. */
  shareWrong: number | null
}
/** `day` is YYYY-MM-DD. */
export type SignupsDay = { day: string; signups: number }
export type TopSpecies = { classId: string; scans: number; share: number; avgProbability: number }
export type RecentUser = { displayName: string | null; joinedAt: string; lastSeenAt: string; scanCount: number }
export type RecentUsersPage = { total: number; users: RecentUser[] }
export type MostWrong = {
  classId: string
  wrong: number
  withFeedback: number
  shareWrong: number
  /** What people most often said it was instead. */
  topSuggestedClassId: string | null
}
