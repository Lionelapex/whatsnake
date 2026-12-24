import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackend } from './createBackend'
import { safeStorage, type KeyValueStore } from './storage'
import type { NewScan } from './types'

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
let calls: Call[]
let online: boolean
let reply: (call: Call) => Response | Promise<Response>
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function make(over: { url?: string; currentUrl?: string } = {}) {
  const loadSupabase = vi.fn(() => import('@supabase/supabase-js'))
  const backend = createBackend({
    url: 'url' in over ? over.url : URL_,
    anonKey: 'sb_publishable_test',
    store,
    loadSupabase,
    fetch: async (input, init) => {
      const url = new URL(String(input))
      const call = {
        path: url.pathname + url.search,
        method: init?.method ?? 'GET',
        headers: new Headers(init?.headers),
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
      }
      calls.push(call)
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
  await b.deleteAccount()
  store.setItem('snakeid.deviceId', 'd')
  await b.setFeedback('x', 'wrong', '1')
  expect(calls.at(-1)!.path).toContain('set_anon_feedback')

  const sql = readFileSync('supabase/migrations/20261224000000_init.sql', 'utf8')
  const rpcs = calls.filter((c) => c.path.includes('/rpc/'))
  expect(new Set(rpcs.map((c) => c.path.split('/').pop())).size).toBeGreaterThanOrEqual(8)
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
