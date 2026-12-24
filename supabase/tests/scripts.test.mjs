// Runs the owner's photo scripts against a small stand-in for the Supabase API.
//   node --test supabase/tests/scripts.test.mjs
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const KEY = 'sb_secret_test'
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
let rows, files, onDownload, server, url, out

const row = (n, status, extra = {}) => ({
  id: id(n), storage_path: `file-${n}.jpg`, status, confirmed_class_id: status === 'confirmed' ? '30851' : null,
  consent_version: '2026-12', lat: n === 5 ? null : -15.42, lon: n === 5 ? null : 28.28, upload_expires_at: '2020-01-01T00:00:00+00:00', ...extra,
})
// PostgREST filters used by the scripts: eq, in, gt, lt.
const matches = (r, params) =>
  [...params].every(([column, condition]) => {
    if (['select', 'order', 'limit'].includes(column)) return true
    const [, op, value] = /^(\w+)\.(.*)$/.exec(condition)
    if (op === 'eq') return r[column] === value
    if (op === 'gt') return r[column] > value
    if (op === 'lt') return Date.parse(r[column]) < Date.parse(value)
    if (op === 'in') return value.slice(1, -1).split(',').includes(r[column])
    throw new Error(`unknown filter ${op}`)
  })

before(async () => {
  server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null
    const { pathname, searchParams } = new URL(request.url, 'http://x')
    const send = (data, status = 200) => {
      response.writeHead(status, { 'Content-Type': Buffer.isBuffer(data) ? 'image/jpeg' : 'application/json' })
      response.end(Buffer.isBuffer(data) ? data : JSON.stringify(data))
    }
    if (request.headers.apikey !== KEY) return send({ message: 'no key' }, 401)
    if (pathname === '/rest/v1/photo_contributions') {
      const found = rows.filter((r) => matches(r, searchParams)).sort((a, b) => (a.id < b.id ? -1 : 1))
      if (request.method === 'DELETE') {
        rows = rows.filter((r) => !found.includes(r))
        return send([])
      }
      return send(found.slice(0, 2)) // small pages, to test paging
    }
    if (pathname === '/storage/v1/object/list/photo-contributions')
      return send([...files.keys()].sort().slice(body.offset, body.offset + 2).map((name) => ({ name })))
    if (pathname === '/storage/v1/object/photo-contributions' && request.method === 'DELETE') {
      for (const name of body.prefixes) files.delete(name)
      return send([])
    }
    const name = pathname.split('/photo-contributions/')[1]
    if (files.has(name)) {
      onDownload?.(name)
      return send(files.get(name))
    }
    send({ statusCode: '404', message: 'Object not found' }, 400)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${server.address().port}`
})
after(() => server.close())
beforeEach((t) => {
  onDownload = null
  out = mkdtempSync(join(tmpdir(), 'photos-'))
  rows = [row(1, 'confirmed'), row(2, 'pending'), row(3, 'withdrawn'), row(4, 'rejected'), row(5, 'confirmed'), row(6, 'confirmed')]
  files = new Map(rows.map((r) => [r.storage_path, jpeg]))
})

function run(script, args = [], env = { SUPABASE_URL: url, SUPABASE_SECRET_KEY: KEY }) {
  const file = fileURLToPath(new URL(`../scripts/${script}`, import.meta.url))
  // NO_PROXY: the stand-in is on this computer.
  const options = { env: { PATH: process.env.PATH, NO_PROXY: '*', ...env } }
  return new Promise((done) => execFile(process.execPath, [file, ...args], options, (error, stdout, stderr) =>
    done({ code: error?.code ?? 0, text: stdout + stderr })))
}

test('both scripts refuse to start without the key', async () => {
  for (const script of ['export-photos.mjs', 'purge-photos.mjs']) assert.equal((await run(script, [out], {})).code, 1)
})

test('export: only confirmed photos, with a CSV', async () => {
  assert.equal((await run('export-photos.mjs', [out])).code, 0)
  assert.deepEqual(readdirSync(join(out, 'photos')).sort(), [1, 5, 6].map((n) => `${id(n)}.jpg`))
  assert.deepEqual(readFileSync(join(out, 'photos.csv'), 'utf8').trim().split('\n'), [
    'path,class_id,consent_version,contribution_id,lat,lon',
    ...[1, 5, 6].map((n) => `photos/${id(n)}.jpg,30851,2026-12,${id(n)},${n === 5 ? ',' : '-15.42,28.28'}`),
  ])
  assert.equal(readFileSync(join(out, '.gitignore'), 'utf8'), '*\n')
})

test('export again: photos withdrawn since are removed, other files are left alone', async () => {
  await run('export-photos.mjs', [out])
  writeFileSync(join(out, 'photos', 'my-own.jpg'), 'x')
  rows[0].status = 'withdrawn'
  assert.equal((await run('export-photos.mjs', [out])).code, 0)
  assert.deepEqual(readdirSync(join(out, 'photos')).sort(), [`${id(5)}.jpg`, `${id(6)}.jpg`, 'my-own.jpg'])
  assert.ok(!readFileSync(join(out, 'photos.csv'), 'utf8').includes(id(1)))
})

test('export: a photo withdrawn while it runs is left out', async () => {
  onDownload = (name) => name === 'file-6.jpg' && (rows[0].status = 'withdrawn')
  await run('export-photos.mjs', [out])
  assert.ok(!existsSync(join(out, 'photos', `${id(1)}.jpg`)))
  assert.ok(!readFileSync(join(out, 'photos.csv'), 'utf8').includes(id(1)))
})

test('export: a file that is no JPEG is skipped and reported', async () => {
  files.set('file-1.jpg', Buffer.from('<html>'))
  const result = await run('export-photos.mjs', [out])
  assert.equal(result.code, 1)
  assert.match(result.text, /1 skipped/)
  assert.ok(!existsSync(join(out, 'photos', `${id(1)}.jpg`)))
})

test('purge: withdrawn photos and files without a row go, the rest stays', async () => {
  files.set('left-behind.jpg', jpeg)
  files.delete('file-2.jpg') // started long ago, never arrived
  rows.push(row(7, 'pending', { upload_expires_at: new Date().toISOString() })) // started just now
  assert.equal((await run('purge-photos.mjs', ['--dry-run'])).code, 0)
  assert.equal(files.size, 6)
  assert.equal(rows.length, 7)

  assert.equal((await run('purge-photos.mjs')).code, 0)
  assert.deepEqual([...files.keys()].sort(), ['file-1.jpg', 'file-4.jpg', 'file-5.jpg', 'file-6.jpg'])
  assert.deepEqual(rows.map((r) => r.id), [1, 4, 5, 6, 7].map(id))
})

test('purge --rejected also removes rejected photos', async () => {
  assert.equal((await run('purge-photos.mjs', ['--rejected'])).code, 0)
  assert.deepEqual(rows.map((r) => r.status), ['confirmed', 'pending', 'confirmed', 'confirmed'])
  assert.ok(!files.has('file-4.jpg') && files.has('file-2.jpg'))
})

test.afterEach(() => rmSync(out, { recursive: true, force: true }))
