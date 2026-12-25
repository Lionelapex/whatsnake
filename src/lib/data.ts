import speciesJson from '../../data/species.json'
import groupsJson from '../../data/groups.json'
import photosJson from '../../data/reference-photos.json'
import type { Danger, Group, PhotoCredit, Species } from './types'

export const species = (speciesJson as unknown as Species[])
  .slice()
  .sort((a, b) => a.commonName.localeCompare(b.commonName))
const groups = groupsJson as unknown as Group[]
const photos = photosJson as unknown as Record<string, PhotoCredit>

const speciesById = new Map(species.map((s) => [s.id, s]))
const groupsById = new Map(groups.map((g) => [g.id, g]))

export const getSpecies = (id: string) => speciesById.get(id)
export const getGroup = (id: string) => groupsById.get(id)
/** For "not a snake": every group except the unnamed snake. */
export const otherAnimals = groups.filter((g) => g.id !== 'group:other-snake')
export const isSnake = (id: string) => !id.startsWith('group:')

export function nameOf(id: string): string {
  return speciesById.get(id)?.commonName ?? groupsById.get(id)?.name ?? 'Unknown'
}

/** A snake with no entry counts as unknown, never as harmless. */
export function dangerOf(id: string): Danger {
  return speciesById.get(id)?.danger ?? groupsById.get(id)?.danger ?? 'unknown'
}

export const isDangerous = (d: Danger) => d === 'deadly' || d === 'dangerous'

export function photoOf(id: string): (PhotoCredit & { src: string }) | undefined {
  const p = photos[id]
  return p && { ...p, src: `${import.meta.env.BASE_URL}species/${p.file.split('/').pop()}` }
}

export const DANGER_LABEL: Record<Danger, string> = {
  deadly: 'Deadly',
  dangerous: 'Dangerous',
  mild: 'Mild venom',
  harmless: 'Harmless',
  unknown: 'Not well known',
}

export function searchSpecies(query: string, onlyDangerous: boolean): Species[] {
  const q = query.trim().toLowerCase()
  return species.filter((s) => {
    if (onlyDangerous && !isDangerous(s.danger)) return false
    if (!q) return true
    return [s.commonName, s.scientificName, s.afrikaansName ?? '', ...s.otherNames].some((n) =>
      n.toLowerCase().includes(q),
    )
  })
}
