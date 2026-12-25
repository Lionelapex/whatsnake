import type { ReactNode } from 'react'
import { DANGER_LABEL, getSpecies, photoOf } from '../lib/data'
import type { Danger, Species } from '../lib/types'
import { Icon } from '../ui'

const STATUS_ICON = { deadly: 'warning', dangerous: 'warning', mild: 'warning', harmless: 'tick', unknown: 'question' } as const
const MEANING: Record<Danger, string> = {
  deadly: 'Its bite can kill',
  dangerous: 'A bite needs a hospital',
  mild: 'Little effect on most people',
  harmless: 'Not known to be harmful to people',
  unknown: 'Treat it as dangerous',
}
function meaningOf(s: Species) {
  if (s.danger === 'harmless' && /not venomous|no venom/i.test(s.medicalNote ?? '')) return 'Not venomous'
  if (s.danger === 'dangerous' && !s.venomType) return 'No venom, but it can badly hurt you'
  return MEANING[s.danger]
}

/** Name and danger in one block of colour, readable in a second. The colour never stands alone: there is always a word and a sign. */
export function SpeciesHead({ s, guess }: { s: Species; guess?: boolean }) {
  return (
    <div className={`head ${s.danger}`}>
      <p className="head-status"><Icon name={STATUS_ICON[s.danger]} size={34} /><span><strong>{DANGER_LABEL[s.danger]}</strong><span>{meaningOf(s)}</span></span></p>
      <h1>{s.commonName}</h1>
      <p className="head-latin">{s.scientificName}</p>
      {guess && s.danger === 'harmless' && <p className="head-guess">Only if it really is this snake. A photo can mislead, so do not touch it.</p>}
    </div>
  )
}

const Fact = ({ icon, name, children }: { icon: Parameters<typeof Icon>[0]['name']; name: string; children: ReactNode }) => (
  <div className="fact"><Icon name={icon} size={26} /><div><dt>{name}</dt><dd>{children}</dd></div></div>
)

export function DangerTag({ s }: { s: Species }) {
  return <span className={`tag ${s.danger}`}>{DANGER_LABEL[s.danger]}</span>
}

export function SpeciesTile({ s, note }: { s: Species; note?: string }) {
  const photo = photoOf(s.id)
  return (
    <a className="tile" href={`#/snakes/${s.id}`}>
      <span className="tile-photo">
        {photo ? <img src={photo.src} alt="" loading="lazy" /> : <span className="nophoto">No photo yet</span>}
        <DangerTag s={s} />
      </span>
      <strong>{s.commonName}</strong>
      <i>{s.scientificName}</i>
      {note && <span className="tile-note">{note}</span>}
    </a>
  )
}

const LICENSE_PAGE: Record<string, string> = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
}

/** Who took the picture, with a link to the original. Goes right under the picture. */
export function Credit({ id }: { id: string }) {
  const p = photoOf(id)
  if (!p) return null
  const site = /inaturalist\.org/.test(p.sourceUrl) ? 'iNaturalist' : new URL(p.sourceUrl).hostname.replace(/^www\./, '')
  return (
    <p className="credit">Photo by <strong>{p.credit}</strong>. <a href={p.sourceUrl} target="_blank" rel="noreferrer">See the original on {site}</a>. Licence:{' '}
      {LICENSE_PAGE[p.license] ? <a href={LICENSE_PAGE[p.license]} target="_blank" rel="noreferrer">{p.license}</a> : p.license}</p>
  )
}

/** Everything known about one snake. Used on its own page and under a result. */
export function SpeciesDetails({ s }: { s: Species }) {
  const names = [s.afrikaansName, ...s.otherNames].filter(Boolean)
  const alike = s.confusedWith.map(getSpecies).filter((o): o is Species => !!o)
  return (
    <div className="stack roomy">
      <section className={`bite ${s.danger}`}><h2>If it bites</h2><p>{s.medicalNote}</p></section>
      <section><h2>How to recognise it</h2><ul className="signs">{s.lookFor.map((l) => <li key={l}><Icon name="eye" size={22} />{l}</li>)}</ul></section>
      <dl className="facts">
        {s.venomType && <Fact icon="drop" name="Venom">{s.venomType}</Fact>}
        {s.adultLengthCm && <Fact icon="ruler" name="Adult length">{s.adultLengthCm[0]} to {s.adultLengthCm[1]} cm</Fact>}
        <Fact icon="moves" name="Behaviour">{s.behaviour}</Fact>
        <Fact icon="home" name="Lives in">{s.habitat}</Fact>
        <Fact icon="pin" name="Found">{s.range}</Fact>
        {names.length > 0 && <Fact icon="book" name="Also called">{names.join(', ')}</Fact>}
      </dl>
      {alike.length > 0 && <section><h2>Easily mistaken for</h2><div className="grid">{alike.map((o) => <SpeciesTile key={o.id} s={o} />)}</div></section>}
      <details><summary>Sources</summary><p>Collected from the pages below. A snake expert has not reviewed this page yet.</p><ul>{s.sources.map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer">{u.replace(/^https?:\/\/(www\.)?/, '')}</a></li>)}</ul></details>
    </div>
  )
}
