#!/usr/bin/env node
// Deletes the image files of withdrawn photos that the app could not delete itself, and then their rows.
//
//   SUPABASE_URL=... SUPABASE_SECRET_KEY=... node supabase/scripts/purge-photos.mjs [--dry-run] [--rejected]
//
// --dry-run   only say what would be deleted
// --rejected  also delete the photos an admin rejected
import { allRows, BUCKET, connect, must } from './common.mjs'

const dryRun = process.argv.includes('--dry-run')
const goes = process.argv.includes('--rejected') ? ['withdrawn', 'rejected'] : ['withdrawn']
const supabase = connect()

async function listFiles() {
  const files = []
  for (;;) {
    const page = must(
      await supabase.storage.from(BUCKET).list('', { limit: 1000, offset: files.length, sortBy: { column: 'name', order: 'asc' } }),
    )
    if (!page.length) return files
    files.push(...page.map((file) => file.name))
  }
}

// Files first, rows second. A row always exists before its file, so a new upload can't look like a leftover.
const files = await listFiles()
const rows = await allRows(supabase, 'id, storage_path, status, upload_expires_at')
const keep = new Set(rows.filter((row) => !goes.includes(row.status)).map((row) => row.storage_path))
const extra = files.filter((name) => !keep.has(name))

const present = new Set(files)
const dayAgo = Date.now() - 86_400_000
const oldRows = rows.filter(
  (row) =>
    goes.includes(row.status) ||
    // Started, but the image never came.
    (row.status === 'pending' && !present.has(row.storage_path) && Date.parse(row.upload_expires_at) < dayAgo),
)

if (dryRun) console.log(`Would delete ${extra.length} files and ${oldRows.length} rows.`)
else {
  for (let i = 0; i < extra.length; i += 100) must(await supabase.storage.from(BUCKET).remove(extra.slice(i, i + 100)))
  const left = (await listFiles()).filter((name) => extra.includes(name))
  if (left.length) throw new Error(`${left.length} files are still there. Nothing else was changed; try again.`)
  for (let i = 0; i < oldRows.length; i += 100) {
    const ids = oldRows.slice(i, i + 100).map((row) => row.id)
    // Status again: a pending row may have been started afresh in the meantime.
    must(await supabase.from('photo_contributions').delete().in('id', ids).in('status', goes))
    must(
      await supabase.from('photo_contributions').delete().in('id', ids).eq('status', 'pending')
        .lt('upload_expires_at', new Date(dayAgo).toISOString()),
    )
  }
  console.log(`Deleted ${extra.length} files and ${oldRows.length} rows.`)
}
