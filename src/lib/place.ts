/** Roughly where an animal was seen. Rounded to about 1 km before it is used anywhere. */
export interface Place {
  lat: number
  lon: number
  from: 'photo' | 'phone'
}

export function roughPlace(lat: number, lon: number, from: Place['from']): Place | undefined {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)) return undefined
  const r = (n: number) => Math.round(n * 100) / 100
  return { lat: r(lat), lon: r(lon), from }
}

/** The GPS position a phone wrote into a JPEG, if there is one. Any oddity in the file means "no place". */
export function placeInJpeg(buf: ArrayBuffer): Place | undefined {
  try {
    const d = new DataView(buf)
    if (d.getUint16(0) !== 0xffd8) return undefined
    let at = 2
    while (d.getUint8(at) === 0xff && d.getUint8(at + 1) !== 0xda) {
      const isExif = d.getUint8(at + 1) === 0xe1 && d.getUint32(at + 4) === 0x45786966
      if (isExif) return fromTiff(d, at + 10)
      at += 2 + d.getUint16(at + 2)
    }
  } catch { /* cut short or damaged */ }
  return undefined
}

function fromTiff(d: DataView, base: number): Place | undefined {
  const le = d.getUint16(base) === 0x4949
  const u16 = (o: number) => d.getUint16(base + o, le)
  const u32 = (o: number) => d.getUint32(base + o, le)
  const entry = (ifd: number, tag: number) => {
    for (let i = 0; i < u16(ifd); i++) if (u16(ifd + 2 + i * 12) === tag) return ifd + 2 + i * 12
    return undefined
  }
  const gps = entry(u32(4), 0x8825)
  if (gps === undefined) return undefined
  const ifd = u32(gps + 8)
  const degrees = (refTag: number, tag: number, negative: string) => {
    const ref = entry(ifd, refTag)
    const e = entry(ifd, tag)
    if (ref === undefined || e === undefined) return NaN
    const o = u32(e + 8)
    const part = (i: number) => u32(o + i * 8) / u32(o + i * 8 + 4)
    const seconds = part(2)
    const v = part(0) + part(1) / 60 + (Number.isFinite(seconds) ? seconds : 0) / 3600
    return String.fromCharCode(d.getUint8(base + ref + 8)) === negative ? -v : v
  }
  return roughPlace(degrees(1, 2, 'S'), degrees(3, 4, 'W'), 'photo')
}

/** Where the phone is now. The phone asks the person first, unless they already chose. */
export const askPlace = () =>
  new Promise<Place | undefined>((done) => {
    if (!navigator.geolocation) return done(undefined)
    navigator.geolocation.getCurrentPosition(
      (p) => done(roughPlace(p.coords.latitude, p.coords.longitude, 'phone')),
      () => done(undefined),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 10 * 60_000 },
    )
  })

/** Shows the phone's own location question once, right after the person agrees to the terms. */
export const askForPlace = () => void askPlace()

/** Where the phone is now, only if already allowed. It never opens a question over a result. */
export async function phonePlace(): Promise<Place | undefined> {
  try {
    const s = await navigator.permissions.query({ name: 'geolocation' })
    return s.state === 'granted' ? await askPlace() : undefined
  } catch {
    return undefined
  }
}
