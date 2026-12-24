import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackend } from './createBackend'
import { memoryPhotoStore, type PhotoStore } from './photoStore'
import { safeStorage, type KeyValueStore } from './storage'
import type { NewScan, SharePhotoInput } from './types'

// Uses the real supabase-js; only the network is fake.
const URL_ = 'https://project.example.test'
const scan: NewScan = {
  results: [
    { id: '100', p: 0.2 },
    { id: '30851', p: 0.7 },
  ],
  dangerFlag: true,
  source: 'camera',
  modelVersion: 'v1 (int8)',
}

type Call = { path: string; method: string; headers: Headers; body: any }
let store: KeyValueStore
let photoStore: PhotoStore
let calls: Call[]
let online: boolean
let reply: (call: Call) => Response | Promise<Response>
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function make(over: { url?: string; currentUrl?: string } = {}) {
  const mine = calls // late background requests of an earlier test must not land in this one
  const loadSupabase = vi.fn(() => import('@supabase/supabase-js'))
  const backend = createBackend({
    url: 'url' in over ? over.url : URL_,
    anonKey: 'sb_publishable_test',
    store,
    photoStore,
    loadSupabase,
    fetch: async (input, init) => {
      const url = new URL(String(input))
      const call = {
        path: url.pathname + url.search,
        method: init?.method ?? 'GET',
        headers: new Headers(init?.headers),
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
      }
      mine.push(call)
      return reply(call)
    },
    isOnline: () => online,
    currentUrl: () => over.currentUrl ?? 'https://app.example.test/',
  })
  return { ...backend, loadSupabase }
}

function signIn(userId: string) {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=/g, '')
  const exp = Math.floor(Date.now() / 1000) + 3600
  store.setItem(
    'snakeid.auth',
    JSON.stringify({
      access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: userId, exp })}.c2ln`,
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      user: { id: userId, email: 'someone@example.test', user_metadata: { full_name: 'Some One' } },
    }),
  )
}
const recorded = () => calls.filter((c) => c.path.endsWith('/rpc/record_scan'))
const waiting = () => JSON.parse(store.getItem('snakeid.scanQueue') ?? '[]')

beforeEach(() => {
  store = safeStorage(() => {
    throw new Error('memory only')
  })
  photoStore = memoryPhotoStore()
  calls = []
  online = true
  reply = () => json(null)
})

describe('without Supabase settings', () => {
  it('answers everything safely and never touches the network', async () => {
    const b = make({ url: undefined })
    const no = { ok: false, reason: 'not_configured' }
    expect(b.isConfigured).toBe(false)
    expect(await b.getSession()).toBeNull()
    expect(await b.isAdmin()).toBe(false)
    for (const result of [
      b.signInWithGoogle('/'),
      b.signOut(),
      b.deleteAccount(),
      b.recordScan(scan),
      b.listMyScans(),
      b.deleteScan('x'),
      b.setFeedback('x', 'right'),
      b.admin.overview(),
      b.admin.signupsByDay(),
      b.admin.topSpecies(),
      b.admin.recentUsers(),
      b.admin.mostWrong(),
      b.admin.pendingPhotos(),
      b.admin.reviewPhoto('x', null),
      b.admin.photoUrl('x'),
      b.sharePhoto(photo()),
      b.withdrawMyPhotos(),
      b.speciesNear(-15, 28),
    ])
      expect(await result).toMatchObject(no)
    const listener = vi.fn()
    b.onAuthChange(listener)
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith(null))
    expect(calls).toEqual([])
    expect(waiting()).toEqual([])
    expect(b.loadSupabase).not.toHaveBeenCalled()
  })
})

const photo = (over: Partial<SharePhotoInput> = {}): SharePhotoInput => ({
  image: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2])], { type: 'image/jpeg' }),
  scanId: '99999999-0000-4000-8000-000000000001',
  results: scan.results,
  source: 'camera',
  modelVersion: 'v1',
  consentVersion: '2026-12',
  consentedAt: '2026-12-24T10:00:00+02:00',
  ...over,
})

describe('shared photos', () => {
  // A small stand-in for the server: rows, files, and an optional fault.
  let files: Set<string>
  let rows: Map<string, string>
  let fault: ((c: Call) => Response | Promise<Response> | undefined) | null
  beforeEach(() => {
    files = new Set()
    rows = new Map()
    fault = null
    reply = async (c) => {
      const broken = await fault?.(c)
      if (broken) return broken
      const file = c.path.split('/photo-contributions/')[1]
      if (c.path.endsWith('/start_photo_upload')) {
        const path = rows.get(c.body.p_id) ?? `path-${rows.size + 1}.jpg`
        rows.set(c.body.p_id, path)
        return json({ path, uploaded: files.has(path) })
      }
      if (c.path.endsWith('/withdraw_photos'))
        return json([...rows].filter(([id, path]) => c.body.p_ids.includes(id) && files.has(path)).map(([id, path]) => ({ id, path })))
      if (file && c.method === 'POST') files.add(file)
      if (file && c.method === 'DELETE' && !files.delete(file)) return json({ statusCode: '404', message: 'Object not found' }, 400)
      return json(null)
    }
  })
  const starts = () => calls.filter((c) => c.path.endsWith('/start_photo_upload'))
  const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'))

  it('asks for a path, then uploads there without overwrite, without supabase-js', async () => {
    const b = make()
    expect(await b.sharePhoto(photo())).toMatchObject({ ok: true, data: { status: 'sent' } })
    expect(calls.map((c) => c.method + ' ' + c.path)).toEqual([
      'POST /rest/v1/rpc/start_photo_upload',
      'POST /storage/v1/object/photo-contributions/path-1.jpg',
    ])
    expect(calls[0]!.body).toMatchObject({ p_consent_version: '2026-12', p_consented_at: '2026-12-24T08:00:00.000Z' })
    expect(calls[0]!.body.p_anon_device_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(calls[1]!.headers.get('content-type')).toBe('image/jpeg')
    expect(calls[1]!.headers.get('x-upsert')).toBe('false')
    expect(b.sharedPhotoCount()).toBe(1)
    expect(await photoStore.all()).toEqual([])
    expect(b.loadSupabase).not.toHaveBeenCalled()
  })

  it('signed in: the row is made with the login, the file is sent without it', async () => {
    signIn('user-a')
    await make().sharePhoto(photo())
    expect(calls[0]!.body.p_anon_device_id).toBeNull()
    expect(calls[0]!.headers.get('authorization')).toMatch(/^Bearer ey/)
    expect(calls[1]!.headers.get('authorization')).toBe('Bearer sb_publishable_test')
  })

  it('sends the place rounded to about 1 km, and leaves out one that makes no sense', async () => {
    const b = make()
    const sent = async (place: any) => {
      calls.length = 0
      expect(await b.sharePhoto(photo({ place }))).toMatchObject({ ok: true })
      const { p_lat, p_lon, p_place_from } = calls[0]!.body
      return [p_lat, p_lon, p_place_from]
    }
    expect(await sent({ lat: -15.416667, lon: 28.283333, from: 'photo' })).toEqual([-15.42, 28.28, 'photo'])
    expect(await sent({ lat: 5.6, lon: -0.001, from: 'phone' })).toEqual([5.6, 0, 'phone'])
    for (const bad of [
      undefined, null, {}, { lat: 0, lon: 0, from: 'photo' }, { lat: 0.004, lon: 0.004, from: 'photo' },
      { lat: 91, lon: 20, from: 'photo' }, { lat: NaN, lon: 20, from: 'photo' }, { lat: '1', lon: '2', from: 'photo' }, { lat: 1, lon: 2, from: 'x' },
    ])
      expect(await sent(bad)).toEqual([null, null, null])
  })

  it('asks for species near a coarse point, not the exact position', async () => {
    const b = make()
    fault = () => json([{ class_id: '30851', sightings: 4 }])
    expect(await b.speciesNear(-15.4167, 28.2833)).toEqual({ ok: true, data: [{ classId: '30851', sightings: 4 }] })
    expect(calls[0]!.body).toEqual({ p_lat: -15.5, p_lon: 28.25, p_radius_km: 50 })
    expect(b.loadSupabase).not.toHaveBeenCalled()
    expect(await b.speciesNear(NaN, 28)).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('refuses what the server would refuse, without a request', async () => {
    const b = make()
    for (const bad of [
      { image: new Blob(['x'], { type: 'image/png' }) },
      { image: new Blob([new Uint8Array(614_401)], { type: 'image/jpeg' }) },
      { image: new Blob([], { type: 'image/jpeg' }) },
      { consentVersion: '' },
      { consentedAt: 'yesterday' },
      { results: [] },
    ])
      expect(await b.sharePhoto(photo(bad))).toMatchObject({ ok: false, reason: 'invalid' })
    expect(calls).toEqual([])
    expect(b.sharedPhotoCount()).toBe(0)
  })

  it('keeps at most 5 photos offline and sends them later', async () => {
    const b = make()
    online = false
    for (let i = 0; i < 7; i++) expect(await b.sharePhoto(photo())).toMatchObject({ data: { status: 'queued' } })
    expect(await photoStore.all()).toHaveLength(5)
    expect(b.sharedPhotoCount()).toBe(5)
    online = true
    await b.flushPhotos()
    expect(files.size).toBe(5)
    expect(await photoStore.all()).toEqual([])
  })

  it('an upload that breaks off is tried again with the same id', async () => {
    const b = make()
    fault = (c) => (c.path.includes('/storage/') ? noNetwork() : undefined)
    expect(await b.sharePhoto(photo())).toMatchObject({ data: { status: 'queued' } })
    fault = null
    await b.flushPhotos()
    expect(new Set(starts().map((c) => c.body.p_id)).size).toBe(1)
    expect(files.size).toBe(1)
  })

  it('does not upload twice when only the answer was lost', async () => {
    const b = make()
    fault = (c) => {
      if (!c.path.includes('/storage/')) return
      files.add('path-1.jpg')
      return noNetwork()
    }
    await b.sharePhoto(photo())
    fault = null
    calls.length = 0
    await b.flushPhotos()
    expect(calls).toHaveLength(1)
    expect(await photoStore.all()).toEqual([])
  })

  it.each([
    ['full', 507, { code: 'PT507', message: 'photos_full' }],
    ['rate_limited', 429, { code: 'PT429', message: 'rate_limited' }],
  ])('answers "%s" and does not keep the photo', async (reason, status, body) => {
    const b = make()
    fault = () => json(body, status)
    expect(await b.sharePhoto(photo())).toMatchObject({ ok: false, reason })
    expect(await photoStore.all()).toEqual([])
    expect(b.sharedPhotoCount()).toBe(0)
  })

  it('withdraws sent and waiting photos and deletes the files', async () => {
    const b = make()
    await b.sharePhoto(photo())
    await b.sharePhoto(photo())
    online = false
    await b.sharePhoto(photo())
    online = true
    expect(await b.withdrawMyPhotos()).toEqual({ ok: true, data: { count: 3 } })
    expect(files.size).toBe(0)
    expect(await photoStore.all()).toEqual([])
    expect(b.sharedPhotoCount()).toBe(0)
    expect(starts()).toHaveLength(2)
  })

  it('offline: waiting photos go at once, sent ones stay counted until it works', async () => {
    const b = make()
    await b.sharePhoto(photo())
    online = false
    await b.sharePhoto(photo())
    expect(await b.withdrawMyPhotos()).toMatchObject({ ok: false, reason: 'offline' })
    expect(await photoStore.all()).toEqual([])
    expect(b.sharedPhotoCount()).toBe(1)
    online = true
    expect(await b.withdrawMyPhotos()).toMatchObject({ data: { count: 1 } })
  })

  it('tries again later when a file could not be deleted', async () => {
    const b = make()
    await b.sharePhoto(photo())
    fault = (c) => (c.method === 'DELETE' ? json({ statusCode: '403' }, 400) : undefined)
    expect(await b.withdrawMyPhotos()).toMatchObject({ data: { count: 1 } })
    expect(files.size).toBe(1)
    fault = null
    await b.flushPhotos()
    expect(files.size).toBe(0)
    calls.length = 0
    await b.flushPhotos()
    expect(calls).toEqual([])
  })

  it('withdrawing waits for an upload under way', async () => {
    const b = make()
    let release = () => {}
    fault = (c) => (c.path.includes('/storage/') && c.method === 'POST' ? new Promise<undefined>((r) => (release = () => r(undefined))) : undefined) as any
    const sharing = b.sharePhoto(photo())
    await vi.waitFor(() => expect(calls.some((c) => c.path.includes('/storage/'))).toBe(true))
    const withdrawing = b.withdrawMyPhotos()
    release()
    await sharing
    expect(await withdrawing).toMatchObject({ data: { count: 1 } })
    expect(files.size).toBe(0)
  })

  it('nothing shared: withdrawing is fine and needs no request', async () => {
    expect(await make().withdrawMyPhotos()).toEqual({ ok: true, data: { count: 0 } })
    expect(calls).toEqual([])
  })

  it('deleting the account deletes the files the server names', async () => {
    signIn('user-a')
    const b = make()
    await b.sharePhoto(photo())
    fault = (c) => (c.path.endsWith('/delete_my_account') ? json([{ id: 'x', path: 'path-1.jpg' }]) : undefined)
    expect(await b.deleteAccount()).toEqual({ ok: true, data: null })
    expect(files.size).toBe(0)
    expect(b.sharedPhotoCount()).toBe(0)
  })

  it('does not send photos somebody else left waiting', async () => {
    signIn('user-a')
    online = false
    await make().sharePhoto(photo())
    signIn('user-b')
    online = true
    await make().flushPhotos()
    expect(starts()).toEqual([])
  })
})

describe('signed out', () => {
  it('sends an anonymous scan without downloading supabase-js', async () => {
    const b = make()
    expect(await b.recordScan(scan)).toMatchObject({ ok: true, data: { status: 'sent' } })
    await b.recordScan(scan)
    const [first, second] = recorded()
    expect(first!.body).toMatchObject({
      p_results: [
        { id: '30851', p: 0.7 },
        { id: '100', p: 0.2 },
      ],
      p_danger_flag: true,
      p_model_version: 'v1-int8-',
    })
    expect(first!.body.p_anon_device_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(second!.body.p_anon_device_id).toBe(first!.body.p_anon_device_id)
    // A publishable key is not a token, so it must not be sent as one.
    expect(first!.headers.get('apikey')).toBe('sb_publishable_test')
    expect(first!.headers.has('authorization')).toBe(false)
    expect(b.loadSupabase).not.toHaveBeenCalled()
  })

  it('keeps scans while offline and sends them later with the same id', async () => {
    const b = make()
    online = false
    const result = await b.recordScan(scan)
    expect(result).toMatchObject({ ok: true, data: { status: 'queued' } })
    expect(calls).toEqual([])
    online = true
    await b.flushQueue()
    expect(recorded().map((c) => c.body.p_id)).toEqual([result.ok && result.data.id])
    expect(waiting()).toEqual([])
  })

  it('keeps a scan on network failure or rate limit, drops one the server calls invalid', async () => {
    const b = make()
    reply = () => Promise.reject(new TypeError('Failed to fetch'))
    expect(await b.recordScan(scan)).toMatchObject({ data: { status: 'queued' } })
    reply = () => json({ code: 'PT429', message: 'rate_limited' }, 429)
    await b.flushQueue()
    expect(waiting()).toHaveLength(1)
    reply = () => json({ code: '22023', message: 'invalid_scan: field' }, 400)
    await b.flushQueue()
    expect(waiting()).toEqual([])
  })

  it('takes feedback while the scan is waiting, and after it was sent', async () => {
    const b = make()
    online = false
    const result = await b.recordScan(scan)
    const id = result.ok ? result.data.id : ''
    expect(await b.setFeedback(id, 'wrong', '555')).toMatchObject({ ok: true })
    online = true
    await b.flushQueue()
    expect(recorded()[0]!.body).toMatchObject({ p_feedback: 'wrong', p_suggested_class_id: '555' })
    reply = () => json(true)
    expect(await b.setFeedback(id, 'right')).toEqual({ ok: true, data: null })
    const call = calls.at(-1)!
    expect(call.path).toBe('/rest/v1/rpc/set_anon_feedback')
    expect(call.body).toEqual({
      p_id: id,
      p_anon_device_id: recorded()[0]!.body.p_anon_device_id,
      p_feedback: 'right',
      p_suggested_class_id: null,
    })
    expect(b.loadSupabase).not.toHaveBeenCalled()
  })

  it('reports feedback that was not saved', async () => {
    const b = make()
    expect(await b.setFeedback('x', 'right')).toMatchObject({ ok: false, reason: 'not_found' })
    expect(calls).toEqual([]) // never scanned here, so nothing to ask
    await b.recordScan(scan)
    reply = () => json(false)
    expect(await b.setFeedback('x', 'right')).toMatchObject({ ok: false, reason: 'not_found' })
    reply = () => json({ code: 'PT429', message: 'rate_limited' }, 429)
    expect(await b.setFeedback('x', 'right')).toMatchObject({ ok: false, reason: 'rate_limited' })
    online = false
    expect(await b.setFeedback('x', 'right')).toMatchObject({ ok: false, reason: 'offline' })
  })

  it('never holds more than 50 waiting scans', async () => {
    const b = make()
    online = false
    for (let i = 0; i < 60; i++) await b.recordScan(scan)
    expect(waiting()).toHaveLength(50)
  })

  it('scales probabilities that add up to more than 1, and ignores NaN', async () => {
    const b = make()
    await b.recordScan({ ...scan, results: [{ id: '1', p: 1 }, { id: '2', p: 1 }, { id: '3', p: NaN }] })
    expect(recorded()[0]!.body.p_results).toEqual([{ id: '1', p: 0.5 }, { id: '2', p: 0.5 }])
    expect(await b.recordScan({ ...scan, results: [] })).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('only returns from Google to our own site', async () => {
    const goto: string[] = []
    vi.stubGlobal('window', { location: { assign: (u: string) => goto.push(u) }, addEventListener() {}, removeEventListener() {} })
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' })
    try {
      const b = make()
      for (const path of ['/history?x=1', '//evil.test/', 'https://evil.test/', '/\\evil.test', 'javascript:alert(1)'])
        expect(await b.signInWithGoogle(path)).toMatchObject({ ok: true })
      const back = goto.map((u) => new URL(u).searchParams.get('redirect_to'))
      expect(back[0]).toBe('https://app.example.test/history?x=1')
      expect(new Set(back.slice(1))).toEqual(new Set(['https://app.example.test/']))
      expect(new URL(goto[0]!).searchParams.get('code_challenge')).toBeTruthy()

      // Hosted in a subfolder, with hash routes.
      goto.length = 0
      const sub = make({ currentUrl: 'https://someone.example.test/app/?x=1#/result' })
      await sub.signInWithGoogle()
      await sub.signInWithGoogle('#/me')
      expect(goto.map((u) => new URL(u).searchParams.get('redirect_to'))).toEqual([
        'https://someone.example.test/app/',
        'https://someone.example.test/app/#/me',
      ])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it('loads supabase-js to finish a sign-in when Google sends the person back', async () => {
  const b = make({ currentUrl: 'https://app.example.test/?code=abc' })
  await b.getSession()
  expect(b.loadSupabase).toHaveBeenCalledOnce()
})

describe('signed in', () => {
  it('sends the scan with the login and no device number', async () => {
    signIn('user-a')
    const b = make()
    expect(await b.getSession()).toEqual({ userId: 'user-a', displayName: 'Some One', email: 'someone@example.test' })
    expect(await b.recordScan(scan)).toMatchObject({ data: { status: 'sent' } })
    expect(recorded()[0]!.body.p_anon_device_id).toBeNull()
    expect(recorded()[0]!.headers.get('authorization')).toMatch(/^Bearer ey/)
  })

  it('does not send one person\'s waiting scans under another account', async () => {
    signIn('user-a')
    online = false
    await make().recordScan(scan)
    signIn('user-b')
    online = true
    const b = make()
    await b.recordScan(scan)
    expect(recorded()).toHaveLength(1)
    expect(waiting().map((x: any) => x.userId)).toEqual(['user-a'])
  })

  it('can still give feedback on a scan made before signing in', async () => {
    const before = await make().recordScan(scan)
    const id = before.ok ? before.data.id : ''
    signIn('user-a')
    reply = (c) => json(c.path.includes('/scans?') ? [] : true)
    expect(await make().setFeedback(id, 'wrong')).toMatchObject({ ok: true })
    expect(calls.at(-1)!.body).toMatchObject({ p_id: id, p_feedback: 'wrong' })
    expect(calls.at(-1)!.headers.has('authorization')).toBe(false)
  })

  it('shows the saved login while offline', async () => {
    signIn('user-a')
    online = false
    const b = make()
    expect(await b.getSession()).toMatchObject({ userId: 'user-a' })
    expect(await b.listMyScans()).toMatchObject({ ok: false, reason: 'offline' })
    expect(b.loadSupabase).not.toHaveBeenCalled()
  })

  it('reports refusals, and "not found" when nothing changed', async () => {
    signIn('user-a')
    const b = make()
    reply = () => json({ code: '42501', message: 'admin_only' }, 403)
    expect(await b.admin.overview()).toMatchObject({ ok: false, reason: 'forbidden' })
    expect(await b.isAdmin()).toBe(false)
    reply = () => json([])
    expect(await b.deleteScan('gone')).toMatchObject({ ok: false, reason: 'not_found' })
    reply = () => Promise.reject(new TypeError('Failed to fetch'))
    expect(await b.setFeedback('x', 'right')).toMatchObject({ ok: false, reason: 'offline' })
  }, 20_000)

  it('deleting the account clears the login and the waiting scans', async () => {
    signIn('user-a')
    online = false
    const b = make()
    await b.recordScan(scan)
    online = true
    const seen: unknown[] = []
    b.onAuthChange((s) => seen.push(s?.userId ?? null))
    reply = (c) => (c.path.endsWith('record_scan') ? json({ message: 'x' }, 500) : json(null))
    expect(await b.deleteAccount()).toMatchObject({ ok: true })
    expect(await b.getSession()).toBeNull()
    expect(waiting()).toEqual([])
    await vi.waitFor(() => expect(seen.at(-1)).toBeNull())
  })
})

it('calls only functions, arguments and columns that the migration defines', async () => {
  signIn('user-a')
  const b = make()
  await b.recordScan(scan)
  await b.isAdmin()
  await b.admin.overview()
  await b.admin.signupsByDay()
  reply = () => json([])
  await b.admin.topSpecies()
  await b.admin.mostWrong()
  await b.listMyScans()
  await b.setFeedback('x', 'wrong', '1')
  reply = () => json({ total: 0, users: [] })
  await b.admin.recentUsers()
  reply = () => json({ total: 0, photos: [] })
  await b.admin.pendingPhotos()
  await b.admin.reviewPhoto('x', '1')
  reply = () => json({ path: 'p.jpg', uploaded: false })
  await b.sharePhoto(photo())
  reply = () => json([])
  await b.withdrawMyPhotos()
  await b.speciesNear(1, 2)
  await b.deleteAccount()
  store.setItem('snakeid.deviceId', 'd')
  await b.setFeedback('x', 'wrong', '1')
  expect(calls.at(-1)!.path).toContain('set_anon_feedback')

  const sql = readFileSync('supabase/migrations/20261224000000_init.sql', 'utf8')
  const rpcs = calls.filter((c) => c.path.includes('/rpc/'))
  expect(new Set(rpcs.map((c) => c.path.split('/').pop())).size).toBeGreaterThanOrEqual(13)
  for (const call of rpcs) {
    const name = call.path.split('/').pop()!
    const params = new RegExp(`create function public\\.${name}\\(([^)]*)\\)`).exec(sql)?.[1]
    expect(params, name).toBeDefined()
    for (const arg of Object.keys(call.body ?? {})) expect(params!.split(/\W+/), `${name}.${arg}`).toContain(arg)
  }
  const table = /create table public\.scans \(([\s\S]*?)\n\);/.exec(sql)![1]!
  const selected = new URL(calls.find((c) => c.path.includes('/scans?select=id%2Ccreated'))!.path, URL_).searchParams.get('select')!
  for (const column of selected.split(',')) expect(table).toMatch(new RegExp(`^\\s*${column}\\s`, 'm'))
})
