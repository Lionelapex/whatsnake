import { DANGER_LABEL, getSpecies, isDangerous, photoOf } from '../lib/data'
import type { Species } from '../lib/types'

export function DangerTag({ s }: { s: Species }) {
  return <span className={isDangerous(s.danger) ? 'danger-word' : 'plain-word'}>{DANGER_LABEL[s.danger]}</span>
}

export function SpeciesTile({ s }: { s: Species }) {
  const photo = photoOf(s.id)
  return (
    <a className="tile" href={`#/snakes/${s.id}`}>
      <span className="tile-photo">
        {photo ? <img src={photo.src} alt="" loading="lazy" /> : <span className="nophoto">No photo yet</span>}
      </span>
      <strong>{s.commonName}</strong>
      <i>{s.scientificName}</i>
      <DangerTag s={s} />
    </a>
  )
}

export function Credit({ id }: { id: string }) {
  const p = photoOf(id)
  return p ? <a className="credit" href={p.sourceUrl} target="_blank" rel="noreferrer">Photo: {p.credit}, {p.license}</a> : null
}

/** Everything known about one snake. Used on its own page and under a result. */
export function SpeciesDetails({ s }: { s: Species }) {
  const names = [s.afrikaansName, ...s.otherNames].filter(Boolean)
  const alike = s.confusedWith.map(getSpecies).filter((o): o is Species => !!o)
  return (
    <div className="stack roomy">
      <p className={isDangerous(s.danger) ? 'calm warn' : 'calm'}><strong>{DANGER_LABEL[s.danger]}.</strong> {s.medicalNote}</p>
      <section><h2>What to look for</h2><ul className="steps">{s.lookFor.map((l) => <li key={l}>{l}</li>)}</ul></section>
      <dl className="facts">
        {s.adultLengthCm && <><dt>Adult length</dt><dd>{s.adultLengthCm[0]} to {s.adultLengthCm[1]} cm</dd></>}
        <dt>Lives in</dt><dd>{s.habitat}</dd>
        <dt>Found</dt><dd>{s.range}</dd>
        <dt>Behaviour</dt><dd>{s.behaviour}</dd>
        {s.venomType && <><dt>Venom</dt><dd>{s.venomType}</dd></>}
        {names.length > 0 && <><dt>Also called</dt><dd>{names.join(', ')}</dd></>}
      </dl>
      {alike.length > 0 && <section><h2>Easily mistaken for</h2><div className="grid">{alike.map((o) => <SpeciesTile key={o.id} s={o} />)}</div></section>}
      <details><summary>Sources</summary><p>Collected from the pages below. A snake expert has not reviewed this page yet.</p><ul>{s.sources.map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer">{u.replace(/^https?:\/\/(www\.)?/, '')}</a></li>)}</ul></details>
    </div>
  )
}
