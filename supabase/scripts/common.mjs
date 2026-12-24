// Shared by the owner's scripts. The secret key skips every protection, so it is only read from the
// environment: never put it in a file in this repository, and never in a VITE_ variable.
import { createClient } from '@supabase/supabase-js'

export const BUCKET = 'photo-contributions'

export function connect() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY first. See docs/SETUP-SUPABASE.md.')
    process.exit(1)
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function must({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

/** All rows, 1000 at a time. `change` narrows the query. */
export async function allRows(supabase, columns, change = (query) => query) {
  const rows = []
  for (let last = null; ; ) {
    let query = change(supabase.from('photo_contributions').select(columns)).order('id').limit(1000)
    if (last) query = query.gt('id', last)
    const page = must(await query)
    rows.push(...page)
    // Ask until there is nothing left: a project can be set to return fewer than 1000 at a time.
    if (!page.length) return rows
    last = page.at(-1).id
  }
}
