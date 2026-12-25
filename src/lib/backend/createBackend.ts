import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { createHelpers } from './helpers'
import { createPhotoSharing, PHOTO_BUCKET } from './photos'
import type { PhotoStore } from './photoStore'
import { createQueue, type QueuedScan } from './queue'
import type { KeyValueStore } from './storage'
import type {
  AdminOverview,
  BackendSession,
  Failure,
  FailReason,
  Feedback,
  MostWrong,
  NewScan,
  PendingPhotosPage,
  RecentUsersPage,
  RecordedScan,
  Result,
  ScanRecord,
  ScanResult,
  SignupsDay,
  SpeciesNear,
  TopSpecies,
} from './types'

const AUTH_KEY = 'snakeid.auth'
const DEVICE_KEY = 'snakeid.deviceId'
const TIMEOUT_MS = 15_000
/** 600 KB takes a while on a weak signal. */
const UPLOAD_TIMEOUT_MS = 90_000
const MAX_TRIES = 20
const SCAN_COLUMNS =
  'id, created_at, top_class_id, top_probability, results, danger_flag, source, model_version, feedback, suggested_class_id'

export type BackendDeps = {
  url: string | undefined
  /** The public browser key: "publishable", or the older "anon". */
  anonKey: string | undefined
  store: KeyValueStore
  photoStore: PhotoStore
  /** Loads supabase-js. Only called for people who are, or are about to be, signed in. */
  loadSupabase: () => Promise<Pick<typeof import('@supabase/supabase-js'), 'createClient'>>
  fetch: typeof fetch
  isOnline: () => boolean
  currentUrl: () => string
}

const ok = <T>(data: T): Result<T> => ({ ok: true, data })
const fail = (reason: FailReason, message: string = reason): Failure => ({ ok: false, reason, message })

type ApiError = { message?: string; code?: string }

function toFailure(error: ApiError, status: number): Failure {
  const message = error.message || `HTTP ${status}`
  if (message.includes('not_signed_in') || status === 401) return fail('not_signed_in', message)
  if (status === 507 || error.code === 'PT507') return fail('full', message)
  if (status === 429 || error.code === 'PT429') return fail('rate_limited', message)
  if (status === 403 || error.code === '42501') return fail('forbidden', message)
  if (['22023', '23514', '22P02'].includes(error.code ?? '')) return fail('invalid', message)
  if (status === 0) return fail('offline', message)
  return fail('unknown', message)
}

const cleanVersion = (version: string) => version.replace(/[^A-Za-z0-9._+-]+/g, '-').slice(0, 40) || 'unknown'

function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Older phones.
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Bring model output into the form the server accepts: best 5, no NaN, sum not above 1. */
function cleanResults(results: ScanResult[]): ScanResult[] {
  const best = results
    .filter((r) => Number.isFinite(r.p))
    .map((r) => ({ id: r.id, p: Math.min(1, Math.max(0, r.p)) }))
    .sort((a, b) => b.p - a.p)
    .slice(0, 5)
  const sum = best.reduce((total, r) => total + r.p, 0)
  return best.map((r) => ({ id: r.id, p: Number((sum > 1 ? r.p / sum : r.p).toFixed(4)) }))
}

function toSession(user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }): BackendSession {
  const name = user.user_metadata?.full_name ?? user.user_metadata?.name
  return { userId: user.id, displayName: typeof name === 'string' && name ? name : null, email: user.email || null }
}

export function createBackend(deps: BackendDeps) {
  const url = deps.url?.trim().replace(/\/+$/, '') ?? ''
  const anonKey = deps.anonKey?.trim() ?? ''
  const isConfigured = Boolean(url && anonKey)
  const { store } = deps
  const queue = createQueue(store)
  const listeners = new Set<(session: BackendSession | null) => void>()

  const timedFetch = async (input: RequestInfo | URL, init?: RequestInit, timeout = TIMEOUT_MS): Promise<Response> => {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), timeout)
    init?.signal?.addEventListener('abort', () => abort.abort())
    try {
      return await deps.fetch(input, { ...init, signal: abort.signal })
    } finally {
      clearTimeout(timer)
    }
  }

  // ---- supabase-js, loaded only when needed ----

  let clientPromise: Promise<SupabaseClient> | null = null
  let lastTouch = 0
  function client(): Promise<SupabaseClient> {
    clientPromise ??= deps.loadSupabase().then(({ createClient }) => {
      const created = createClient(url, anonKey, {
        auth: { storageKey: AUTH_KEY, storage: store, flowType: 'pkce', detectSessionInUrl: true },
        global: { fetch: (input, init) => timedFetch(input, init) },
      })
      created.auth.onAuthStateChange((event, session) => {
        // supabase-js holds a lock during this callback, so do the work after it returns.
        setTimeout(() => {
          notify(session ? toSession(session.user) : null)
          if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
            // This event also fires every time the tab gets focus; once an hour is enough.
            if (Date.now() - lastTouch > 3_600_000) {
              lastTouch = Date.now()
              void created.rpc('touch_last_seen').then(undefined, () => {})
            }
            void flushQueue()
            void photos.flushPhotos()
          }
        }, 0)
      })
      return created
    })
    // A failed download (offline) must not stick.
    clientPromise.catch(() => (clientPromise = null))
    return clientPromise
  }

  function notify(session: BackendSession | null) {
    // An expired token with no connection looks like a sign-out, but the login is still on the device.
    const effective = session ?? storedSession()
    for (const listener of [...listeners]) listener(effective)
  }

  /** The saved login, read without supabase-js and without a connection. */
  function storedSession(): BackendSession | null {
    try {
      const saved = JSON.parse(store.getItem(AUTH_KEY) ?? 'null') as Session | null
      return saved?.user?.id ? toSession(saved.user) : null
    } catch {
      return null
    }
  }

  /** Google sends people back with ?code= in the address. supabase-js turns it into a login. */
  function returningFromGoogle(): boolean {
    return new URL(deps.currentUrl()).searchParams.has('code')
  }

  /** Run a request as the signed-in person; turns every kind of failure into a Failure. */
  async function asUser<T>(
    run: (c: SupabaseClient, userId: string) => PromiseLike<{ data: unknown; error: ApiError | null; status: number }>,
    map: (data: any) => T, // eslint-disable-line @typescript-eslint/no-explicit-any
  ): Promise<Result<T>> {
    if (!isConfigured) return fail('not_configured')
    if (!deps.isOnline()) return fail('offline')
    try {
      const session = await getSession()
      if (!session) return fail('not_signed_in')
      const { data, error, status } = await run(await client(), session.userId)
      return error ? toFailure(error, status) : ok(map(data))
    } catch (e) {
      return fail('offline', String(e))
    }
  }

  // ---- account ----

  async function getSession(): Promise<BackendSession | null> {
    if (!isConfigured) return null
    const stored = storedSession()
    if (!returningFromGoogle() && (!stored || !deps.isOnline())) return stored
    try {
      const { data } = await (await client()).auth.getSession()
      return data.session ? toSession(data.session.user) : storedSession()
    } catch {
      return storedSession()
    }
  }

  /** Calls back soon with the current state, then on every change. Returns the function that stops it. */
  function onAuthChange(listener: (session: BackendSession | null) => void): () => void {
    listeners.add(listener)
    void getSession().then((session) => {
      if (listeners.has(listener)) listener(session)
    })
    return () => void listeners.delete(listener)
  }

  /**
   * Leaves the page for Google on success. `redirectPath` is where to come back to, relative to the app's
   * own address, e.g. "#/me". An absolute "/..." breaks when the app is hosted in a subfolder.
   */
  async function signInWithGoogle(redirectPath = './'): Promise<Result<null>> {
    if (!isConfigured) return fail('not_configured')
    if (!deps.isOnline()) return fail('offline')
    const here = new URL(deps.currentUrl())
    let back = new URL('./', here)
    try {
      const wanted = new URL(redirectPath, back)
      if (wanted.origin === here.origin) back = wanted // never send people to another site
    } catch {
      // Not a usable path: go to the start page.
    }
    try {
      const { error } = await (await client()).auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: back.href, queryParams: { prompt: 'select_account' } },
      })
      return error ? toFailure(error, error.status ?? 0) : ok(null)
    } catch (e) {
      return fail('offline', String(e))
    }
  }

  /** Signs out on this device. Works offline. */
  async function signOut(): Promise<Result<null>> {
    if (!isConfigured) return fail('not_configured')
    if (deps.isOnline()) await flushQueue()
    try {
      if (storedSession()) await (await client()).auth.signOut({ scope: 'local' })
    } catch {
      // The server could not be told; forgetting the login here is what counts.
    }
    store.removeItem(AUTH_KEY)
    notify(null)
    return ok(null)
  }

  /** Deletes the account and all its scans on the server, for good, and withdraws the photos shared with it. */
  async function deleteAccount(): Promise<Result<null>> {
    const userId = storedSession()?.userId
    const result = await asUser((c) => c.rpc('delete_my_account'), (data) => data ?? [])
    if (!result.ok) return result
    if (userId) {
      queue.removeUser(userId)
      await photos.accountDeleted(userId, result.data)
    }
    await signOut()
    return ok(null)
  }

  // ---- scans ----

  function deviceId(): string {
    let id = store.getItem(DEVICE_KEY)
    if (!id) {
      id = uuid()
      store.setItem(DEVICE_KEY, id)
    }
    return id
  }

  async function send(item: QueuedScan): Promise<Result<unknown>> {
    const args = {
      p_id: item.id,
      p_results: item.results,
      p_danger_flag: item.dangerFlag,
      p_source: item.source,
      p_model_version: item.modelVersion,
      p_scanned_at: item.scannedAt,
      p_feedback: item.feedback,
      p_suggested_class_id: item.suggestedClassId,
      p_anon_device_id: item.userId ? null : deviceId(),
    }
    if (item.userId) return asUser((c) => c.rpc('record_scan', args), (data) => data)
    return callSignedOut('record_scan', args)
  }

  /** One plain request, so supabase-js is not downloaded for people who are signed out. */
  const callSignedOut = (name: string, args: object) => post(`rest/v1/rpc/${name}`, args)

  async function post(path: string, args?: object): Promise<Result<unknown>> {
    if (!deps.isOnline()) return fail('offline')
    try {
      const response = await timedFetch(`${url}/${path}`, {
        method: args ? 'POST' : 'GET',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: args && JSON.stringify(args),
      })
      const body: unknown = await response.json().catch(() => null)
      return response.ok ? ok(body) : toFailure((body as ApiError | null) ?? {}, response.status)
    } catch (e) {
      return fail('offline', String(e))
    }
  }

  /** File storage, with the public key only: the server's rules look at the path, not at who is asking. */
  async function callStorage(method: 'POST' | 'DELETE', path: string, image?: ArrayBuffer): Promise<Result<null>> {
    if (!deps.isOnline()) return fail('offline')
    try {
      const response = await timedFetch(
        `${url}/storage/v1/object/${PHOTO_BUCKET}/${encodeURIComponent(path)}`,
        {
          method,
          // Same headers as supabase-js sends when nobody is signed in.
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${anonKey}`,
            ...(image && { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }),
          },
          body: image ?? null,
        },
        image ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS,
      )
      if (response.ok) return ok(null)
      // Storage often answers 400 with the real status in the body.
      const body = (await response.json().catch(() => null)) as { statusCode?: string; message?: string } | null
      const status = Number(body?.statusCode) || response.status
      if (status === 404) return fail('not_found', body?.message)
      if (status === 413 || status === 415) return fail('invalid', body?.message)
      return fail('unknown', body?.message ?? `HTTP ${status}`)
    } catch (e) {
      return fail('offline', String(e))
    }
  }

  const photos = createPhotoSharing({
    isConfigured,
    store,
    photoStore: deps.photoStore,
    isOnline: deps.isOnline,
    myUserId: () => storedSession()?.userId ?? null,
    deviceId,
    existingDeviceId: () => store.getItem(DEVICE_KEY),
    uuid,
    cleanResults,
    cleanVersion,
    rpc: (name, args, signedIn) => (signedIn ? asUser((c) => c.rpc(name, args), (data) => data) : callSignedOut(name, args)),
    storage: callStorage,
  })

  /**
   * Which species were confirmed around a place, most seen first. Works signed out. A species only shows once
   * 3 different people's devices saw it there. The radius (1 to 300 km) works in steps of about 28 km.
   */
  async function speciesNear(lat: number, lon: number, radiusKm = 50): Promise<Result<SpeciesNear[]>> {
    if (!isConfigured) return fail('not_configured')
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return fail('invalid', 'place')
    // The server uses the same coarse grid, so there is no need to send it the person's position.
    const coarse = (x: number) => Math.round(x * 4) / 4 || 0
    const result = await callSignedOut('species_near', { p_lat: coarse(lat), p_lon: coarse(lon), p_radius_km: radiusKm })
    if (!result.ok) return result
    const rows = result.data as { class_id: string; sightings: number }[]
    return ok(rows.map((r) => ({ classId: r.class_id, sightings: r.sightings })))
  }

  let flushing: Promise<void> | null = null
  /** Sends waiting scans. Safe to call at any time; runs by itself when the connection returns. */
  function flushQueue(): Promise<void> {
    if (!isConfigured) return Promise.resolve()
    flushing ??= flushAll().finally(() => (flushing = null))
    return flushing
  }

  async function flushAll() {
    const skip = new Set<string>()
    const pausedOwners = new Set<string | null>()
    while (deps.isOnline()) {
      const me = storedSession()?.userId
      // Never send someone else's waiting scans under this account.
      const item = queue
        .all()
        .find((x) => !skip.has(x.id) && !pausedOwners.has(x.userId) && (x.userId === null || x.userId === me))
      if (!item) return
      skip.add(item.id)
      const result = await send(item)
      if (result.ok || result.reason === 'invalid') queue.remove(item.id)
      else if (result.reason === 'offline') return
      else if (result.reason === 'rate_limited' || result.reason === 'not_signed_in') pausedOwners.add(item.userId)
      else if (item.tries + 1 >= MAX_TRIES) queue.remove(item.id)
      else queue.update(item.id, { tries: item.tries + 1 })
    }
  }

  /** Call once per scan. Kept on the device first, so it is not lost without a connection. */
  async function recordScan(scan: NewScan): Promise<Result<RecordedScan>> {
    if (!isConfigured) return fail('not_configured')
    const results = cleanResults(scan.results)
    if (!results.length) return fail('invalid', 'no results')
    const id = uuid()
    queue.add({
      id,
      userId: storedSession()?.userId ?? null,
      scannedAt: new Date().toISOString(),
      results,
      dangerFlag: scan.dangerFlag,
      source: scan.source,
      modelVersion: cleanVersion(scan.modelVersion),
      feedback: null,
      suggestedClassId: null,
      tries: 0,
    })
    await flushQueue()
    // A flush that was already running may have finished without seeing this scan.
    if (queue.has(id)) await flushQueue()
    return ok({ id, status: queue.has(id) ? 'queued' : 'sent' })
  }

  /** Newest first. For the next page pass the `createdAt` of the last one as `before`. */
  function listMyScans(options: { limit?: number; before?: string } = {}): Promise<Result<ScanRecord[]>> {
    return asUser(
      (c, userId) => {
        let query = c.from('scans').select(SCAN_COLUMNS).eq('user_id', userId)
        if (options.before) query = query.lt('created_at', options.before)
        return query.order('created_at', { ascending: false }).limit(options.limit ?? 50)
      },
      (rows: Record<string, any>[]) => // eslint-disable-line @typescript-eslint/no-explicit-any
        rows.map((r) => ({
          id: r.id,
          createdAt: r.created_at,
          topClassId: r.top_class_id,
          topProbability: r.top_probability,
          results: r.results,
          dangerFlag: r.danger_flag,
          source: r.source,
          modelVersion: r.model_version,
          feedback: r.feedback,
          suggestedClassId: r.suggested_class_id,
        })),
    )
  }

  async function changeOne(run: Parameters<typeof asUser>[0]): Promise<Result<null>> {
    const result = await asUser(run, (rows: unknown[]) => rows.length)
    if (!result.ok) return result
    return result.data ? ok(null) : fail('not_found')
  }

  async function deleteScan(id: string): Promise<Result<null>> {
    if (!isConfigured) return fail('not_configured')
    await flushing
    if (queue.remove(id)) return ok(null)
    return changeOne((c) => c.from('scans').delete().eq('id', id).select('id'))
  }

  /**
   * Was the answer right? Signed-in people can say so at any time. A scan made while signed out takes
   * feedback for 7 days, from the same device, also after signing in. Otherwise the answer is "not_found".
   */
  async function setFeedback(id: string, feedback: Feedback, suggestedClassId: string | null = null): Promise<Result<null>> {
    if (!isConfigured) return fail('not_configured')
    await flushing
    if (queue.update(id, { feedback, suggestedClassId })) return ok(null)
    if (storedSession()) {
      const result = await changeOne((c) =>
        c.from('scans').update({ feedback, suggested_class_id: suggestedClassId }).eq('id', id).select('id'),
      )
      if (result.ok || result.reason !== 'not_found') return result
    }
    const device = store.getItem(DEVICE_KEY)
    if (!device) return fail('not_found') // nothing was ever sent from here while signed out
    const result = await callSignedOut('set_anon_feedback', {
      p_id: id,
      p_anon_device_id: device,
      p_feedback: feedback,
      p_suggested_class_id: suggestedClassId,
    })
    if (!result.ok) return result
    return result.data === true ? ok(null) : fail('not_found')
  }

  // ---- admin ----

  /** For showing the admin screen. The server checks again on every admin request. */
  async function isAdmin(): Promise<boolean> {
    const result = await asUser((c) => c.rpc('is_admin'), (data) => data === true)
    return result.ok && result.data
  }

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const admin = {
    overview: (): Promise<Result<AdminOverview>> =>
      asUser(
        (c) => c.rpc('admin_overview'),
        (d) => ({
          usersTotal: d.users_total,
          usersNewToday: d.users_new_today,
          usersNew7d: d.users_new_7d,
          usersNew30d: d.users_new_30d,
          usersActive7d: d.users_active_7d,
          usersActive30d: d.users_active_30d,
          scansTotal: d.scans_total,
          scans7d: d.scans_7d,
          scansAnonymous: d.scans_anonymous,
          scansSignedIn: d.scans_signed_in,
          scansDangerous: d.scans_dangerous,
          shareDangerous: d.share_dangerous,
          scansWithFeedback: d.scans_with_feedback,
          scansWrong: d.scans_wrong,
          shareWrong: d.share_wrong,
        }),
      ),
    /** Oldest day first, one row for every day (up to 366). */
    signupsByDay: (days = 30): Promise<Result<SignupsDay[]>> =>
      asUser(
        (c) => c.rpc('admin_signups_by_day', { p_days: days }),
        (rows: any[]) => rows.map((r) => ({ day: r.day, signups: r.signups })),
      ),
    /** Leave out `days` for all time. */
    topSpecies: (options: { limit?: number; days?: number } = {}): Promise<Result<TopSpecies[]>> =>
      asUser(
        (c) => c.rpc('admin_top_species', { p_limit: options.limit ?? 10, p_days: options.days ?? null }),
        (rows: any[]) =>
          rows.map((r) => ({ classId: r.class_id, scans: r.scans, share: r.share, avgProbability: r.avg_probability })),
      ),
    /** Newest first, at most 100 a page. */
    recentUsers: (options: { limit?: number; offset?: number } = {}): Promise<Result<RecentUsersPage>> =>
      asUser(
        (c) => c.rpc('admin_recent_users', { p_limit: options.limit ?? 25, p_offset: options.offset ?? 0 }),
        (d) => ({
          total: d.total,
          users: d.users.map((u: any) => ({
            displayName: u.display_name,
            joinedAt: u.joined_at,
            lastSeenAt: u.last_seen_at,
            scanCount: u.scan_count,
          })),
        }),
      ),
    mostWrong: (options: { limit?: number } = {}): Promise<Result<MostWrong[]>> =>
      asUser(
        (c) => c.rpc('admin_most_wrong', { p_limit: options.limit ?? 10 }),
        (rows: any[]) =>
          rows.map((r) => ({
            classId: r.class_id,
            wrong: r.wrong,
            withFeedback: r.with_feedback,
            shareWrong: r.share_wrong,
            topSuggestedClassId: r.top_suggested_class_id,
          })),
      ),
    /** Shared photos waiting for a decision, oldest first, at most 100 a page. */
    pendingPhotos: (options: { limit?: number; offset?: number } = {}): Promise<Result<PendingPhotosPage>> =>
      asUser(
        (c) => c.rpc('admin_pending_photos', { p_limit: options.limit ?? 25, p_offset: options.offset ?? 0 }),
        (d) => ({
          total: d.total,
          photos: d.photos.map((p: any) => ({
            id: p.id,
            createdAt: p.created_at,
            storagePath: p.storage_path,
            results: p.results,
            source: p.source,
            modelVersion: p.model_version,
            feedback: p.feedback,
            suggestedClassId: p.suggested_class_id,
            place: p.place_from ? { lat: p.lat, lon: p.lon, from: p.place_from } : null,
          })),
        }),
      ),
    /** Confirm the photo as this class, or reject it with null. "not_found" if it was withdrawn. */
    reviewPhoto: async (id: string, confirmedClassId: string | null): Promise<Result<null>> => {
      const result = await asUser(
        (c) => c.rpc('admin_review_photo', { p_id: id, p_class_id: confirmedClassId }),
        (data) => data === true,
      )
      if (!result.ok) return result
      return result.data ? ok(null) : fail('not_found')
    },
    /** An address that shows the image for 10 minutes. */
    photoUrl: (storagePath: string): Promise<Result<string>> =>
      asUser(
        async (c) => {
          const { data, error } = await c.storage.from(PHOTO_BUCKET).createSignedUrl(storagePath, 600)
          return { data, error, status: error ? 403 : 200 }
        },
        (data) => data.signedUrl,
      ),
  }
  /* eslint-enable @typescript-eslint/no-explicit-any */

  return {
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
    sharePhoto: photos.sharePhoto,
    sharedPhotoCount: photos.sharedPhotoCount,
    withdrawMyPhotos: photos.withdrawMyPhotos,
    flushPhotos: photos.flushPhotos,
    speciesNear,
    isAdmin,
    admin,
    helpers: createHelpers({ isConfigured, store, rpc: callSignedOut, fn: (name, body?) => post(`functions/v1/${name}`, body) }),
  }
}
