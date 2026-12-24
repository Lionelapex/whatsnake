/** Shapes shared by the backend wrapper and the screens that use it. */

export type FailReason =
  /** The site was built without Supabase settings. */
  | 'not_configured'
  | 'not_signed_in'
  | 'offline'
  | 'rate_limited'
  /** No room for more shared photos. */
  | 'full'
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

export type SharePhotoInput = {
  /** JPEG, already redrawn on a canvas so it carries no location or camera data. At most 600 KB. */
  image: Blob
  scanId?: string
  results: ScanResult[]
  source: ScanSource
  modelVersion: string
  /** Which wording the person agreed to, and when (ISO). */
  consentVersion: string
  consentedAt: string
  /** Left out if it makes no sense (0,0 or out of range); that never stops the photo. */
  place?: Place
}
/** Where the animal was seen, rounded to 2 decimals (about 1 km). */
export type Place = { lat: number; lon: number; from: 'photo' | 'phone' }
/** `sightings`: confirmed photos in a wide area around the place asked about. */
export type SpeciesNear = { classId: string; sightings: number }
export type SharedPhoto = { id: string; status: 'sent' | 'queued' }

/** A shared photo waiting for an admin's decision. */
export type PendingPhoto = {
  id: string
  createdAt: string
  /** Give this to `admin.photoUrl` to show the image. */
  storagePath: string
  results: ScanResult[]
  source: ScanSource
  modelVersion: string
  /** What the person said about the result, if anything. */
  feedback: Feedback | null
  suggestedClassId: string | null
  /** For admins only: never show this to other people. */
  place: Place | null
}
export type PendingPhotosPage = { total: number; photos: PendingPhoto[] }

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
