import type { PhotoStore, WaitingPhoto } from './photoStore'
import type { KeyValueStore } from './storage'
import type { Failure, FailReason, Place, Result, SharedPhoto, SharePhotoInput, ScanResult } from './types'

export const PHOTO_BUCKET = 'photo-contributions'
export const MAX_PHOTO_BYTES = 614_400
const MAX_WAITING = 5
const LOG_KEY = 'snakeid.sharedPhotos'
const FILES_KEY = 'snakeid.photoFilesToDelete'

/** `sent`: the server may know about it, also when we never got an answer. */
type LogEntry = { id: string; userId: string | null; sent: boolean }
type ServerPhoto = { id: string; path: string }

type PhotoDeps = {
  isConfigured: boolean
  store: KeyValueStore
  photoStore: PhotoStore
  isOnline: () => boolean
  myUserId: () => string | null
  deviceId: () => string
  /** The device number if there is one; does not make a new one. */
  existingDeviceId: () => string | null
  uuid: () => string
  cleanResults: (results: ScanResult[]) => ScanResult[]
  cleanVersion: (version: string) => string
  /** Call a database function, as the signed-in person or with the public key only. */
  rpc: (name: string, args: object, signedIn: boolean) => Promise<Result<unknown>>
  /** Call the file storage with the public key. */
  storage: (method: 'POST' | 'DELETE', path: string, image?: ArrayBuffer) => Promise<Result<null>>
}

const ok = <T>(data: T): Result<T> => ({ ok: true, data })
const fail = (reason: FailReason, message: string = reason): Failure => ({ ok: false, reason, message })

/** Rounded to about 1 km, or null if it can't be right. 0,0 is what broken location data looks like. */
export function cleanPlace(place: Place | null | undefined): Place | null {
  if (!place || (place.from !== 'photo' && place.from !== 'phone')) return null
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return null
  if (Math.abs(place.lat) > 90 || Math.abs(place.lon) > 180) return null
  const round = (x: number) => Math.round(x * 100) / 100 || 0 // no -0
  const lat = round(place.lat)
  const lon = round(place.lon)
  return lat === 0 && lon === 0 ? null : { lat, lon, from: place.from }
}

export function createPhotoSharing(deps: PhotoDeps) {
  const { store, photoStore } = deps

  // What this device shared and did not withdraw. Read fresh each time, for other tabs.
  function readList<T>(key: string): T[] {
    try {
      const list: unknown = JSON.parse(store.getItem(key) ?? '[]')
      return Array.isArray(list) ? list : []
    } catch {
      return []
    }
  }
  function saveList(key: string, list: unknown[]) {
    if (list.length) store.setItem(key, JSON.stringify(list.slice(-1000)))
    else store.removeItem(key)
  }
  const log = () => readList<LogEntry>(LOG_KEY)
  const forget = (gone: (entry: LogEntry) => boolean) => saveList(LOG_KEY, log().filter((x) => !gone(x)))

  /** Photos shared from this device and not withdrawn, including those still waiting to be sent. */
  const sharedPhotoCount = (): number => log().length

  async function drop(id: string) {
    await photoStore.remove(id)
    forget((x) => x.id === id)
  }

  async function send(photo: WaitingPhoto): Promise<Result<unknown>> {
    saveList(LOG_KEY, log().map((x) => (x.id === photo.id ? { ...x, sent: true } : x)))
    const started = await deps.rpc(
      'start_photo_upload',
      {
        p_id: photo.id,
        p_anon_device_id: photo.userId ? null : deps.deviceId(),
        p_scan_id: photo.scanId,
        p_results: photo.results,
        p_source: photo.source,
        p_model_version: photo.modelVersion,
        p_consent_version: photo.consentVersion,
        p_consented_at: photo.consentedAt,
        p_lat: photo.place?.lat ?? null,
        p_lon: photo.place?.lon ?? null,
        p_place_from: photo.place?.from ?? null,
      },
      photo.userId !== null,
    )
    if (!started.ok) return started
    const { path, uploaded } = started.data as { path: string; uploaded: boolean }
    return uploaded ? ok(null) : deps.storage('POST', path, photo.image)
  }

  // ---- sending, one at a time ----

  let flushing: Promise<void> | null = null
  const outcomes = new Map<string, Failure>()

  function flushPhotos(): Promise<void> {
    if (!deps.isConfigured || (!log().length && !readList(FILES_KEY).length)) return Promise.resolve()
    flushing ??= flushAll().finally(() => (flushing = null))
    return flushing
  }

  async function flushAll() {
    if (!deps.isOnline()) return
    await deleteFiles([])
    const done = new Set<string>()
    while (deps.isOnline()) {
      const me = deps.myUserId()
      const photo = (await photoStore.all()).find((x) => !done.has(x.id) && (x.userId === null || x.userId === me))
      if (!photo) return
      done.add(photo.id)
      // Withdrawn in another tab.
      if (!log().some((x) => x.id === photo.id)) {
        await photoStore.remove(photo.id)
        continue
      }
      const result = await send(photo)
      if (result.ok) await photoStore.remove(photo.id)
      else {
        outcomes.set(photo.id, result)
        if (result.reason === 'invalid') await drop(photo.id)
        if (result.reason === 'offline') return
      }
    }
  }

  /**
   * Share one photo the person agreed to share. Kept on the device (at most 5) if there is no connection.
   * Any other refusal, such as "full" or "rate_limited", is returned and the photo is not kept.
   */
  async function sharePhoto(input: SharePhotoInput): Promise<Result<SharedPhoto>> {
    if (!deps.isConfigured) return fail('not_configured')
    const results = deps.cleanResults(input.results)
    const consentedAt = new Date(input.consentedAt)
    if (!results.length || !input.consentVersion || Number.isNaN(consentedAt.getTime())) return fail('invalid', 'missing data')
    if (input.image.type !== 'image/jpeg' || !input.image.size || input.image.size > MAX_PHOTO_BYTES)
      return fail('invalid', 'image must be a JPEG of at most 600 KB')

    const photo: WaitingPhoto = {
      id: deps.uuid(),
      userId: deps.myUserId(),
      scanId: input.scanId ?? null,
      results,
      source: input.source,
      modelVersion: deps.cleanVersion(input.modelVersion),
      consentVersion: deps.cleanVersion(input.consentVersion),
      consentedAt: consentedAt.toISOString(),
      place: cleanPlace(input.place),
      image: await input.image.arrayBuffer(),
      addedAt: Date.now(),
    }
    saveList(LOG_KEY, [...log(), { id: photo.id, userId: photo.userId, sent: false } satisfies LogEntry])
    await photoStore.put(photo)
    for (const old of (await photoStore.all()).slice(0, -MAX_WAITING)) await drop(old.id)

    await flushPhotos()
    const waiting = async () => (await photoStore.all()).some((x) => x.id === photo.id)
    // A flush that was already running may have finished without seeing this photo.
    if (!outcomes.has(photo.id) && (await waiting())) await flushPhotos()

    const problem = outcomes.get(photo.id)
    outcomes.delete(photo.id)
    // "unknown" is a server fault, such as a paused project: worth another try later.
    if (!problem || problem.reason === 'offline' || problem.reason === 'unknown')
      return ok({ id: photo.id, status: (await waiting()) ? 'queued' : 'sent' })
    await drop(photo.id)
    return problem
  }

  // ---- withdrawing ----

  /** Deletes the image files of withdrawn photos. What fails is kept and tried again with the next flush. */
  async function deleteFiles(paths: string[]) {
    saveList(FILES_KEY, [...new Set([...readList<string>(FILES_KEY), ...paths])])
    for (const path of readList<string>(FILES_KEY)) {
      const result = await deps.storage('DELETE', path)
      if (!result.ok && result.reason !== 'not_found') {
        return
      }
      saveList(FILES_KEY, readList<string>(FILES_KEY).filter((x) => x !== path))
    }
  }

  /**
   * Withdraws every photo shared from this device, and the account's photos if signed in. Photos still
   * waiting are deleted from the device at once, also when the rest fails for lack of a connection.
   */
  async function withdrawMyPhotos(): Promise<Result<{ count: number }>> {
    if (!deps.isConfigured) return fail('not_configured')
    await flushing // an upload under way must finish first, or its file could arrive after the withdrawal
    const neverSent = new Set(log().filter((x) => !x.sent).map((x) => x.id))
    const withdrawn = new Set(neverSent)
    for (const photo of await photoStore.all()) {
      await photoStore.remove(photo.id)
      withdrawn.add(photo.id)
    }
    forget((x) => neverSent.has(x.id))

    const ids = log().map((x) => x.id)
    const signedIn = deps.myUserId() !== null
    const device = deps.existingDeviceId()
    if (!signedIn && !device && !ids.length) return ok({ count: withdrawn.size })
    const result = await deps.rpc('withdraw_photos', { p_anon_device_id: device, p_ids: ids }, signedIn)
    if (!result.ok) return result
    forget((x) => ids.includes(x.id))
    const photos = result.data as ServerPhoto[]
    await deleteFiles(photos.map((x) => x.path))
    for (const photo of photos) withdrawn.add(photo.id)
    return ok({ count: withdrawn.size })
  }

  /** After the account was deleted: the server already withdrew its photos and says which files to delete. */
  async function accountDeleted(userId: string, photos: ServerPhoto[]) {
    await flushing
    for (const photo of await photoStore.all()) if (photo.userId === userId) await photoStore.remove(photo.id)
    forget((x) => x.userId === userId)
    await deleteFiles(photos.map((x) => x.path))
  }

  return { sharePhoto, sharedPhotoCount, withdrawMyPhotos, flushPhotos, accountDeleted }
}
