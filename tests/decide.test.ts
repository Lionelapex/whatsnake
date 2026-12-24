import { describe, expect, it } from 'vitest'
import { decide, percent, softmax } from '../src/lib/decide'
import classes from '../ml/classes.json'
import species from '../data/species.json'
import groups from '../data/groups.json'
import type { Danger } from '../src/lib/types'

const danger: Record<string, Danger> = { mamba: 'deadly', cobra: 'deadly', mole: 'harmless', house: 'harmless', slug: 'harmless', odd: 'unknown', 'group:scorpion': 'dangerous' }
const d = (id: string) => danger[id] ?? 'unknown'
const t = { confident: 0.8, likely: 0.4, danger: 0.1 }
const g = (o: Record<string, number>) => Object.entries(o).map(([id, p]) => ({ id, p }))

describe('decide', () => {
  it('leads with the dangerous snake even when a harmless one ranks first', () => {
    const v = decide(g({ mole: 0.7, mamba: 0.27, house: 0.03 }), t, d)
    expect(v.top?.id).toBe('mole')
    expect(v.warnAbout?.id).toBe('mamba')
  })
  it('adds up several dangerous species', () => {
    const v = decide(g({ mole: 0.88, mamba: 0.06, cobra: 0.06 }), t, d)
    expect(v.warnAbout?.id).toBe('mamba')
  })
  it('always lists a dangerous snake with 3% or more', () => {
    const v = decide(g({ mole: 0.6, house: 0.2, slug: 0.15, mamba: 0.05 }), t, d)
    expect(v.warnAbout).toBeNull()
    expect(v.rows.map((r) => r.id)).toContain('mamba')
  })
  it('says unsure when nothing stands out', () => {
    expect(decide(g({ mole: 0.3, house: 0.3, slug: 0.4 - 1e-6 }), t, d).certainty).toBe('unsure')
  })
  it('reports no animal only when sure and no snake warning applies', () => {
    expect(decide(g({ 'group:other': 0.95, mole: 0.05 }), t, d).top).toBeNull()
    expect(decide(g({ 'group:other': 0.8, mamba: 0.2 }), t, d).top?.id).toBe('group:other')
    expect(decide(g({ 'group:other': 0.35, mole: 0.3 }), t, d).top).not.toBeNull()
  })
  it('never sounds sure about a snake it cannot name', () => {
    expect(decide(g({ 'group:other-snake': 0.95, mole: 0.05 }), t, d).certainty).toBe('unsure')
  })
  it('does not raise the snake warning for other animals', () => {
    expect(decide(g({ 'group:scorpion': 0.9, mole: 0.1 }), t, d).warnAbout).toBeNull()
  })
})

describe('content', () => {
  it('has an entry for every class the model can answer', () => {
    for (const c of classes) expect(species.some((s) => s.id === c.id) || groups.some((x) => x.id === c.id), c.id).toBe(true)
  })
})

describe('numbers', () => {
  it('softmax sums to 1 and survives large logits', () => {
    const p = softmax([1000, 999, 0], 1.3)
    expect(p.reduce((a, b) => a + b)).toBeCloseTo(1)
    expect(p[0]).toBeGreaterThan(p[1])
  })
  it('never claims 100% or 0%', () => {
    expect(percent(0.9999)).toBe('99%')
    expect(percent(0.001)).toBe('under 1%')
    expect(percent(0.9)).toBe('90%')
  })
})
