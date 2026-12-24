import { useEffect, useMemo, useState } from 'react'
import { getLabels } from '../lib/classifier'
import { getSpecies, isDangerous, photoOf, searchSpecies } from '../lib/data'
import { BittenLink, Page, TopBar } from '../ui'
import { LearnLink } from './Learn'
import { Credit, SpeciesDetails, SpeciesTile } from './SpeciesDetails'

export function Snakes() {
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState(false)
  const list = useMemo(() => searchSpecies(query, only), [query, only])
  return (
    <Page at="snakes">
      <div className="pad stack">
        <h1>Snakes</h1>
        <LearnLink />
        <label className="field">Search by name
          <input type="search" value={query} placeholder="Try mamba or pofadder" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="chips">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>All</button>
          <button type="button" className="red" aria-pressed={only} onClick={() => setOnly(true)}>Dangerous</button>
        </div>
        <div className="grid">{list.map((s) => <SpeciesTile key={s.id} s={s} />)}</div>
        {!list.length && <p>No snake matches that name. Try part of the name, or the Afrikaans name.</p>}
      </div>
    </Page>
  )
}

export function SpeciesPage({ id }: { id: string }) {
  const s = getSpecies(id)
  const [unseen, setUnseen] = useState(false)
  useEffect(() => { getLabels().then((l) => setUnseen(!l.classes.some((c) => c.id === id))).catch(() => {}) }, [id])
  if (!s) return <Page at="snakes"><TopBar title="Snakes" /><div className="pad"><h1>This snake is not in the list</h1></div></Page>
  const photo = photoOf(id)
  return (
    <Page at="snakes">
      <TopBar title="Snakes" />
      {photo && <img className="result-photo" src={photo.src} alt={s.commonName} />}
      <div className="pad stack roomy">
        <div><h1>{s.commonName}</h1><p className="latin">{s.scientificName}</p><Credit id={id} /></div>
        {unseen && <p className="notice">A photo check cannot recognise this snake yet. It may show the name of a similar snake.</p>}
        <SpeciesDetails s={s} />
        {isDangerous(s.danger) && <BittenLink />}
      </div>
    </Page>
  )
}
