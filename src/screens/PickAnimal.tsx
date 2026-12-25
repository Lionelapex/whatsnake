import { useMemo, useState } from 'react'
import { nameOf, otherAnimals, photoOf, searchSpecies } from '../lib/data'
import { NO_ANIMAL, STRANGER } from '../lib/decide'
import { Icon } from '../ui'

function Tile({ id, on, choose }: { id: string; on: boolean; choose(id: string): void }) {
  const photo = photoOf(id)
  return (
    <button type="button" className="pick" aria-pressed={on} onClick={() => choose(id)}>
      {photo ? <img src={photo.src} alt="" loading="lazy" /> : <span className="nophoto">No photo yet</span>}
      <span className="pick-name">{nameOf(id)}</span>
      {on && <span className="pick-tick"><Icon name="tick" size={20} /></span>}
    </button>
  )
}

/** Pictures of the likely answers, a search for any other snake, and buttons for what is not a snake. */
export function PickAnimal({ likely, picked, onPick }: { likely: string[]; picked: string | null; onPick(id: string): void }) {
  const [query, setQuery] = useState('')
  const [other, setOther] = useState(() => !!picked && picked !== STRANGER && picked.startsWith('group:'))
  const found = useMemo(() => (query.trim().length > 1 ? searchSpecies(query, false).slice(0, 8) : []), [query])
  return (
    <>
      {likely.length > 0 && <p>Tap the right one, or search for it.</p>}
      {likely.length > 0 && <div className="picks">{likely.map((id) => <Tile key={id} id={id} on={picked === id} choose={onPick} />)}</div>}
      <label className="field">Another snake
        <input type="search" value={query} placeholder="Type a name, such as Natal green" onChange={(e) => setQuery(e.target.value)} />
      </label>
      {found.length > 0 && <div className="picks">{found.map((s) => <Tile key={s.id} id={s.id} on={picked === s.id} choose={onPick} />)}</div>}
      {query.trim().length > 1 && !found.length && <p>No snake matches that name. Try part of the name, the scientific name or the Afrikaans name.</p>}
      <div className="chips wrap">
        <button type="button" aria-pressed={picked === STRANGER} onClick={() => { onPick(STRANGER); setOther(false) }}>Snake not in the list</button>
        <button type="button" aria-expanded={other} onClick={() => setOther(!other)}>Not a snake</button>
      </div>
      {other && <div className="chips wrap">{otherAnimals.map((g) => <button type="button" key={g.id} aria-pressed={picked === g.id} onClick={() => onPick(g.id)}>{g.id === NO_ANIMAL ? 'No animal, or something else' : g.name}</button>)}</div>}
    </>
  )
}
