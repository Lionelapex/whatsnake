import { useMemo, useRef, useState } from 'react'
import * as backend from '../lib/backend'
import { agreement } from '../lib/consent'
import { isSnake, nameOf, otherAnimals, photoOf, searchSpecies } from '../lib/data'
import { STRANGER } from '../lib/decide'
import { type Check, listChecks, updateCheck } from '../lib/history'
import type { Guess } from '../lib/types'
import { Icon } from '../ui'

const find = (id: string) => listChecks().find((c) => c.id === id)

/** The server id arrives a moment after the result opens. Without this wait, a quick answer would never be sent. */
async function scanIdOf(id: string) {
  for (let i = 0; i < 16; i++) {
    const scanId = find(id)?.scanId
    if (scanId || !backend.isConfigured || !agreement()) return scanId
    await new Promise((r) => setTimeout(r, 250))
  }
  return undefined
}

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

/** Asks if the answer was right and, if not, what it really was. The answer goes with the photo, for an expert to check. */
export function WasItRight({ check, top, rows, sure }: { check: Check; top: Guess; rows: Guess[]; sure: boolean }) {
  const [saved, setSaved] = useState({ feedback: check.feedback, actual: check.actual })
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [other, setOther] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const box = useRef<HTMLElement>(null)

  // The app's own best answer was just turned down, so it is not offered again. When unsure, it is one of the choices.
  const likely = rows.map((r) => r.id).filter((id) => isSnake(id) && (!sure || id !== top.id))
  const found = useMemo(() => (query.trim().length > 1 ? searchSpecies(query, false).slice(0, 8) : []), [query])
  const name = nameOf(top.id)

  const save = async (feedback: 'right' | 'wrong' | 'unsure', actual?: string) => {
    setBusy(true)
    const scanId = await scanIdOf(check.id)
    const sent = scanId ? (await backend.setFeedback(scanId, feedback, actual ?? null)).ok : !backend.isConfigured || !agreement()
    setBusy(false)
    setFailed(!sent)
    if (!sent) return
    updateCheck(check.id, { feedback, actual })
    setSaved({ feedback, actual })
    setOpen(false)
    box.current?.scrollIntoView({ block: 'nearest' })
  }
  const change = () => { setSaved({ feedback: undefined, actual: undefined }); setPicked(null); setQuery(''); setOther(false); setOpen(false) }
  const confirm = () => picked && save(picked === top.id ? 'right' : 'wrong', picked === top.id ? undefined : picked)

  const problem = failed && <p role="alert">Not saved. Check your signal and try again.</p>

  if (saved.feedback) {
    return (
      <section className="answer done" ref={box} role="status">
        <Icon name="tick" />
        <p>
          <strong>Thank you. </strong>
          {saved.feedback === 'right' && `You said it is: ${name}.`}
          {saved.feedback === 'wrong' && (saved.actual ? `You said it is: ${nameOf(saved.actual)}.` : `You said it is not: ${name}.`)}
          {saved.feedback === 'unsure' && 'You are not sure, and that is fine.'}
          {' '}Keep your distance, whatever it is.
        </p>
        <button type="button" className="link" onClick={change}>Change</button>
      </section>
    )
  }

  if (sure && !open) {
    return (
      <section className="answer" ref={box}>
        <h2>Did the app get it right?</h2>
        <p>Best match: <strong>{name}</strong></p>
        <div className="answer-buttons">
          <button type="button" className="btn outline" disabled={busy} onClick={() => save('right')}>Yes</button>
          <button type="button" className="btn outline" disabled={busy} onClick={() => { setOpen(true); setFailed(false) }}>No</button>
          <button type="button" className="btn outline" disabled={busy} onClick={() => save('unsure')}>Not sure</button>
        </div>
        <p className="small">Only answer if you know. Do not go closer to look.</p>
        {problem}
      </section>
    )
  }

  return (
    <section className="answer" ref={box}>
      <h2>{sure ? 'What was it really?' : 'Do you know what it was?'}</h2>
      {likely.length > 0 && <p>Tap the right one, or search for it.</p>}
      {likely.length > 0 && <div className="picks">{likely.map((id) => <Tile key={id} id={id} on={picked === id} choose={setPicked} />)}</div>}
      <label className="field">Another snake
        <input type="search" value={query} placeholder="Type a name, such as Natal green" onChange={(e) => setQuery(e.target.value)} />
      </label>
      {found.length > 0 && <div className="picks">{found.map((s) => <Tile key={s.id} id={s.id} on={picked === s.id} choose={setPicked} />)}</div>}
      {query.trim().length > 1 && !found.length && <p>No snake matches that name. Try part of the name, or the Afrikaans name.</p>}
      <div className="chips wrap">
        <button type="button" aria-pressed={picked === STRANGER} onClick={() => { setPicked(STRANGER); setOther(false) }}>Snake not in the list</button>
        <button type="button" aria-expanded={other} onClick={() => setOther(!other)}>Not a snake</button>
      </div>
      {other && <div className="chips wrap">{otherAnimals.map((g) => <button type="button" key={g.id} aria-pressed={picked === g.id} onClick={() => setPicked(g.id)}>{g.name}</button>)}</div>}
      <button type="button" className="btn dark" disabled={!picked || busy} onClick={confirm}>{busy ? 'Saving' : picked ? `Confirm: ${nameOf(picked)}` : 'Choose one first'}</button>
      <button type="button" className="link" disabled={busy} onClick={() => save(sure ? 'wrong' : 'unsure')}>{sure ? 'It is wrong, but I do not know what it was' : 'I do not know'}</button>
      {problem}
    </section>
  )
}
