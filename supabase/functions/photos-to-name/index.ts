// Gives out photos, each with an address that works for 10 minutes.
//
// GET: the photos that everyone may see. The database function photos_to_show() decides which ones.
// POST with a key: the next photos for an approved snake expert. photos_to_name() refuses every other key.
//
// It checks the caller itself, so "verify JWT" is off. The secret key never leaves the server.
const url = Deno.env.get('SUPABASE_URL')!
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const headers = { apikey: secret, Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST',
}
type Photo = { path: string; [key: string]: unknown }
const answer = (body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': cache } })
const ask = (name: string, args: object) =>
  fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) })

/** Adds an address to each photo. A photo whose file is gone is left out. */
async function withAddress(photos: Photo[]) {
  if (!photos.length) return []
  const signed = await fetch(`${url}/storage/v1/object/sign/photo-contributions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ expiresIn: 600, paths: photos.map((p) => p.path) }),
  })
  if (!signed.ok) throw new Error('pictures')
  const links = new Map((await signed.json()).map((s: { path: string; signedURL: string | null }) => [s.path, s.signedURL]))
  return photos.flatMap(({ path, ...photo }) =>
    links.get(path) ? [{ ...photo, file: path.replace('.jpg', ''), url: `${url}/storage/v1${links.get(path)}` }] : [])
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (req.method === 'GET') {
      const r = await ask('photos_to_show', {})
      const data = await r.json()
      if (!r.ok) return answer({ message: 'photos' }, 502)
      const [waiting, named] = await Promise.all([withAddress(data.waiting), withAddress(data.named)])
      return answer({ waiting, named }, 200, 'public, max-age=120')
    }
    if (req.method !== 'POST') return answer({ message: 'method' }, 405)
    const key = await req.json().then((b) => b?.key, () => null)
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) return answer({ message: 'invalid: key', code: '22023' }, 400)
    const r = await ask('photos_to_name', { p_key: key })
    const data = await r.json()
    if (!r.ok) return answer({ message: data.message, code: data.code }, r.status)
    return answer({ total: data.total, photos: await withAddress(data.photos) })
  } catch {
    return answer({ message: 'server' }, 502)
  }
})
