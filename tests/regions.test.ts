import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '../src/lib/countries'
import { dangerOf, getSpecies, isDangerous } from '../src/lib/data'
import { boxAround, countries, getRegion, outline, regionAt, regions, snakesIn } from '../src/lib/regions'

const PUFF_ADDER = '30851'

describe('finding the region', () => {
  it.each([
    ['Cape Town', -33.92, 18.42, 'ZA-WC'],
    ['Durban, on the coast', -29.86, 31.05, 'ZA-NL'],
    ['Johannesburg', -26.2, 28.05, 'ZA-GT'],
    ['Maseru', -29.31, 27.48, 'LS'],
    ['Mbabane', -26.32, 31.14, 'SZ'],
    ['Windhoek', -22.56, 17.08, 'NA-KH'],
    ['Katima Mulilo', -17.5, 24.27, 'NA-CA'],
    ['Maun', -19.98, 23.42, 'BW-NW'],
    ['Harare', -17.83, 31.05, 'ZW-ME'],
    ['Maputo', -25.97, 32.58, 'MZ-L'],
    ['Lusaka', -15.42, 28.28, 'ZM-09'],
    ['Nairobi', -1.29, 36.82, 'KE'],
    ['Sinai', 28.56, 33.95, 'EG'],
    ['Laayoune', 27.15, -13.2, 'EH'],
    ['Marrakesh', 31.63, -8, 'MA'],
  ])('knows %s', (_, lat, lon, id) => expect(regionAt(lat, lon)?.id).toBe(id))
  it('says nothing for places off the map', () => {
    expect(regionAt(51.5, -0.12)).toBeUndefined()
    expect(regionAt(-35, 5)).toBeUndefined()
  })
})

describe('the map data', () => {
  it('has every country of the app', () => {
    for (const name of Object.values(COUNTRIES)) expect(countries).toContain(name)
  })
  it('only names snakes that have a page', () => {
    for (const r of regions) for (const id of Object.keys(r.snakes)) expect(getSpecies(id), `${r.id} ${id}`).toBeDefined()
  })
  it('holds a count for each wide region, and no places of single snakes', () => {
    for (const r of regions) {
      expect(Object.keys(r).sort()).toEqual(['country', 'id', 'name', 'rings', 'snakes'])
      expect(Object.values(r.snakes).every((n) => Number.isInteger(n) && n >= 0)).toBe(true)
    }
  })
  it('lists the puff adder in every province of South Africa', () => {
    const provinces = regions.filter((r) => r.country === 'South Africa')
    expect(provinces).toHaveLength(9)
    for (const r of provinces) expect(r.snakes[PUFF_ADDER], r.id).toBeGreaterThan(10)
  })
  it('draws every region', () => {
    for (const r of regions) expect(outline(r)).toMatch(/^M-?\d+ -?\d+l[-\d ]+z/)
    const { x, y, w, h } = boxAround([getRegion('LS')!])
    expect([x, y, x + w, y + h].map((n) => Math.round(n / 100))).toEqual([27, 29, 29, 31])
  })
})

describe('the list for a region', () => {
  it('never puts a dangerous snake under the other snakes', () => {
    for (const r of regions) {
      const l = snakesIn(r)
      expect(l.others.filter((s) => isDangerous(dangerOf(s.species.id)))).toEqual([])
      expect(l.dangerous.length + l.others.length).toBe(Object.keys(r.snakes).length)
    }
  })
  it('adds the snakes from the rest of the country, dangerous ones first', () => {
    const l = snakesIn(getRegion('NA-OW')!)
    const risky = l.elsewhere.map((s) => isDangerous(dangerOf(s.species.id)))
    expect(l.elsewhere.length).toBeGreaterThan(20)
    expect(risky.lastIndexOf(true)).toBe(l.elsewhereDangerous - 1)
    expect(l.elsewhere.some((s) => s.species.id in getRegion('NA-OW')!.snakes)).toBe(false)
  })
})
