import { describe, expect, it } from 'vitest'
import type { Remover } from '../src/lib/backend'
import { COUNTRIES } from '../src/lib/countries'
import { about, cleanLink, cleanPhone, closest, DIAL, km } from '../src/lib/removers'

const DURBAN = { lat: -29.86, lon: 31.02 }
const at = (name: string, lat: number, lon: number, exact = true): Remover => ({ name, phone: '+27821234567', country: 'ZA', area: 'x', charges: 'free', lat, lon, exact })

describe('snake removers', () => {
  it('measures distance', () => {
    expect(km(DURBAN, { lat: -26.2, lon: 28.05 })).toBeGreaterThan(480) // Johannesburg
    expect(km(DURBAN, { lat: -26.2, lon: 28.05 })).toBeLessThan(515)
    expect(km(DURBAN, DURBAN)).toBe(0)
  })
  it('puts the closest first and leaves out people who are too far away', () => {
    const list = [at('Johannesburg', -26.2, 28.05), at('Ballito', -29.5, 31.2), at('Durban', -29.9, 31), at('Somewhere in the province', -29.8, 31, false)]
    expect(closest(list, DURBAN).map((r) => r.name)).toEqual(['Durban', 'Ballito', 'Somewhere in the province'])
  })
  it('never shows a distance as exact', () => {
    expect(about(3)).toBe('less than 15 km away')
    expect(about(47.3)).toBe('about 50 km away')
  })
  it('reads phone numbers the way people write them, and only with a country code', () => {
    expect(cleanPhone('+27 (0)82 123-4567')).toBe('+27821234567')
    expect(cleanPhone('00263 77 123 4567')).toBe('+263771234567')
    expect(cleanPhone('082 123 4567')).toBeNull()
    expect(cleanPhone('+27 82 CALL ME')).toBeNull()
  })
  it('accepts web addresses the way people write them, and nothing else', () => {
    expect(cleanLink('facebook.com/some.one')).toBe('https://facebook.com/some.one')
    expect(cleanLink('http://www.example.org')).toBe('https://www.example.org')
    for (const bad of ['', 'my page', 'javascript:alert(1)', 'https://user@example.org/', 'https://a.org/<b>']) expect(cleanLink(bad)).toBeNull()
  })
  it('has a dialling code for every country', () => expect(Object.keys(DIAL).sort()).toEqual(Object.keys(COUNTRIES).sort()))
})
