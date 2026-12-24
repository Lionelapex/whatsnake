import { expect, test } from 'vitest'
import safety from '../data/safety.json'
import species from '../data/species.json'
import { COUNTRIES, guessCountry } from '../src/lib/countries'

test('the phone clock decides, not the language', () => {
  expect(guessCountry('Africa/Lusaka', 'en-GB')).toBe('ZM')
  expect(guessCountry('Africa/Lusaka', 'en-ZA')).toBe('ZM')
})
test('asks when a clock is shared by several countries', () => {
  expect(guessCountry('Africa/Johannesburg', 'en-US')).toBeNull()
  expect(guessCountry('Africa/Johannesburg', 'af-ZA')).toBe('ZA')
  expect(guessCountry('Africa/Lagos', 'en-NG')).toBe('NG')
  expect(guessCountry('Europe/London', 'en-GB')).toBeNull()
})
test('every emergency number belongs to a listed country and can be dialled', () => {
  expect(Object.keys(COUNTRIES)).toHaveLength(54)
  for (const c of safety.emergency) {
    expect(COUNTRIES[c.country]).toBeTruthy()
    if (c.phone) expect(c.phone).toMatch(/^\+?\d{2,14}$/)
    expect(c.source).toMatch(/^https?:/)
  }
})
test('every dangerous snake tells people to go to hospital, and look-alikes exist', () => {
  const ids = new Set(species.map((s) => s.id))
  expect(ids.size).toBe(species.length)
  for (const s of species) {
    if (s.danger === 'deadly' || s.danger === 'dangerous') expect(s.medicalNote).toMatch(/hospital/i)
    for (const c of s.confusedWith) expect(ids.has(c)).toBe(true)
  }
})
