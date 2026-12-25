import data from '../../data/regions.json'
import { dangerOf, getSpecies, isDangerous } from './data'
import type { Species } from './types'

/** A province, or a whole country where there are too few reports to split it. */
export interface Region {
  id: string
  name: string
  country: string
  /** Outlines in steps of 0.01 degree: first a longitude and latitude, then the way to each next point. */
  rings: number[][]
  /** Number of reports for each snake. 0 means known from books only. */
  snakes: Record<string, number>
}
export interface Box { x: number; y: number; w: number; h: number }
export interface Listed { species: Species; reports: number }

export const regions = (data.regions as unknown as Region[]).slice().sort((a, b) => a.name.localeCompare(b.name))
export const checked = data.checked
export const countries = [...new Set(regions.map((r) => r.country))].sort((a, b) => a.localeCompare(b))
export const getRegion = (id: string) => regions.find((r) => r.id === id)
export const inCountry = (country: string) => regions.filter((r) => r.country === country)

/** A list from fewer reports than this misses many snakes. */
export const FEW_REPORTS = 200
/** A place this close to an outline still counts, because outlines are simplified. In steps of 0.01 degree, so about 15 km. */
const NEAR = 15

/** The map is drawn with longitude to the right and latitude up, which is close to true around the equator. */
export const outline = (r: Region) =>
  r.rings.map(([x, y, ...rest]) => `M${x} ${-y}l${rest.map((n, i) => (i % 2 ? -n : n)).join(' ')}z`).join('')

const points = (ring: number[]) => {
  const out: [number, number][] = []
  let x = 0
  let y = 0
  for (let i = 0; i < ring.length; i += 2) out.push([(x += ring[i]), (y += ring[i + 1])])
  return out
}

export function boxAround(list: Region[]): Box {
  const all = list.flatMap((r) => r.rings.flatMap(points))
  const xs = all.map(([x]) => x)
  const ys = all.map(([, y]) => -y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** Runs on the phone, so nobody else learns where the person is. */
export function regionAt(lat: number, lon: number): Region | undefined {
  const px = lon * 100
  const py = lat * 100
  let best: Region | undefined
  let bestGap = NEAR
  for (const r of regions) {
    let inside = false
    for (const ring of r.rings) {
      const p = points(ring)
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, ay] = p[i]
        const [bx, by] = p[j]
        if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside
        const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)))
        const gap = Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay))
        if (gap < bestGap) {
          bestGap = gap
          best = r
        }
      }
    }
    if (inside) return r
  }
  return best
}

/** Dangerous snakes always come first. Within each list, the snakes with the most reports lead. */
export function snakesIn(region: Region) {
  const total: Record<string, number> = {}
  for (const r of inCountry(region.country)) for (const [id, n] of Object.entries(r.snakes)) total[id] = (total[id] ?? 0) + n
  const list = (counts: Record<string, number>): Listed[] =>
    Object.entries(counts)
      .map(([id, reports]) => ({ species: getSpecies(id)!, reports }))
      .filter((l) => l.species)
      .sort((a, b) => b.reports - a.reports || a.species.commonName.localeCompare(b.species.commonName))
  const risky = (l: Listed) => isDangerous(dangerOf(l.species.id))
  const here = list(region.snakes)
  const elsewhere = list(Object.fromEntries(Object.entries(total).filter(([id]) => !(id in region.snakes))))
  return {
    dangerous: here.filter(risky),
    others: here.filter((l) => !risky(l)),
    elsewhere: [...elsewhere.filter(risky), ...elsewhere.filter((l) => !risky(l))],
    elsewhereDangerous: elsewhere.filter(risky).length,
    reports: here.reduce((s, l) => s + l.reports, 0),
  }
}
