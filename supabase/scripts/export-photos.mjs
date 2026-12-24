#!/usr/bin/env node
// Downloads the photos an admin confirmed, for training, and writes photos.csv next to them.
//
//   SUPABASE_URL=... SUPABASE_SECRET_KEY=... node supabase/scripts/export-photos.mjs [folder]
//
// Default folder: ml/contributed. Run it again before every training run: photos that were withdrawn
// or rejected since the last time are deleted from the folder too.
// lat and lon are empty when there is no place. They are for training only: do not publish them.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { allRows, BUCKET, connect, must } from './common.mjs'

const folder = resolve(process.argv[2] ?? fileURLToPath(new URL('../../ml/contributed', import.meta.url)))
const photos = join(folder, 'photos')
const supabase = connect()
const confirmed = () =>
  allRows(supabase, 'id, storage_path, confirmed_class_id, consent_version, lat, lon', (query) => query.eq('status', 'confirmed'))

mkdirSync(photos, { recursive: true })
writeFileSync(join(folder, '.gitignore'), '*\n') // these photos must not end up in the public repository

const skipped = new Set()
let downloaded = 0
for (const row of await confirmed()) {
  const file = join(photos, `${row.id}.jpg`)
  if (existsSync(file)) continue
  try {
    const bytes = Buffer.from(await must(await supabase.storage.from(BUCKET).download(row.storage_path)).arrayBuffer())
    if (bytes.length > 614_400 || bytes.subarray(0, 3).toString('hex') !== 'ffd8ff') throw new Error('not a JPEG')
    writeFileSync(`${file}.part`, bytes)
    renameSync(`${file}.part`, file)
    downloaded++
  } catch (error) {
    skipped.add(row.id)
    console.warn(`Skipped ${row.id}: ${error.message}`)
  }
}

// Asked again, so a photo withdrawn while this ran is left out as well.
const rows = (await confirmed()).filter((row) => existsSync(join(photos, `${row.id}.jpg`)))
const keep = new Set(rows.map((row) => `${row.id}.jpg`))
const ours = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg(\.part)?$/
const removed = readdirSync(photos).filter((name) => ours.test(name) && !keep.has(name))
for (const name of removed) rmSync(join(photos, name))

// None of these values can contain a comma or a quote; the database checks their form.
const lines = rows.map((row) => [`photos/${row.id}.jpg`, row.confirmed_class_id, row.consent_version, row.id, row.lat ?? '', row.lon ?? ''].join(','))
writeFileSync(join(folder, 'photos.csv'), ['path,class_id,consent_version,contribution_id,lat,lon', ...lines, ''].join('\n'))
console.log(`${rows.length} photos in ${folder}: ${downloaded} new, ${removed.length} removed, ${skipped.size} skipped.`)
if (skipped.size) process.exitCode = 1
