import { useCallback, useEffect, useState } from 'react'
import * as backend from '../lib/backend'
import type { FailReason, PhotoToName } from '../lib/backend'
import { NO_ANIMAL } from '../lib/decide'
import { nameOf } from '../lib/data'
import { regionAt } from '../lib/regions'
import { GuessRow, Page, TopBar } from '../ui'
import { PickAnimal } from './PickAnimal'

/** Approved experts look at one photo at a time and say what it shows. Two of them must agree before it is used. */
export default function NamePhotos() {
  const [photos, setPhotos] = useState<PhotoToName[]>()
  const [total, setTotal] = useState(0)
  const [why, setWhy] = useState<FailReason>()
  const [picked, setPicked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const r = await backend.helpers.photosToName()
    setWhy(r.ok ? undefined : r.reason)
    if (r.ok) { setPhotos(r.data.photos); setTotal(r.data.total) }
  }, [])
  useEffect(() => { void load() }, [load])

  const photo = photos?.[0]
  const answer = async (id: string | null) => {
    if (!photo) return
    setBusy(true)
    const r = await backend.helpers.namePhoto(photo.file, id)
    setBusy(false)
    if (!r.ok) return setNote(r.reason === 'offline' ? 'Not saved. Check your signal and try again.' : 'Not saved. Please try again.')
    setNote(r.data === 'agreed' ? 'Saved. You and another expert agree, so this one is done.' : r.data === 'closed' ? 'That one was already done.' : 'Saved. Thank you.')
    setPicked(null)
    setTotal((n) => Math.max(0, n - 1))
    const rest = photos!.slice(1)
    setPhotos(rest.length ? rest : undefined)
    if (!rest.length) void load()
    scrollTo(0, 0)
  }

  if (why) return (
    <Page at=""><TopBar title="Back" /><div className="pad stack">
      <h1>{why === 'forbidden' ? 'This page is for approved snake experts' : why === 'rate_limited' ? 'That was a lot of photos' : 'The photos did not load'}</h1>
      {why === 'forbidden' ? <><p>If you know snakes well, sign up. It is free.</p><a className="btn yellow" href="#/join">Sign up or see my sign-up</a></>
        : <><p>{why === 'rate_limited' ? 'Please take a break and come back in an hour.' : 'Check your signal and try again.'}</p><button type="button" className="btn dark" onClick={load}>Try again</button></>}
    </div></Page>
  )
  if (!photos) return <Page at=""><TopBar title="Back" /><div className="pad"><p role="status">Loading photos</p></div></Page>
  if (!photo) return <Page at=""><TopBar title="Back" /><div className="pad stack"><h1>No photos are waiting</h1><p>{note} You have looked at all of them. Please come back another day.</p></div></Page>

  const region = photo.lat !== null && photo.lon !== null ? regionAt(photo.lat, photo.lon) : undefined
  const likely = [...new Set([...photo.results.map((r) => r.id), ...(photo.suggested ? [photo.suggested] : [])])].filter((id) => id !== NO_ANIMAL && !id.startsWith('group:')).slice(0, 6)
  return (
    <Page at="">
      <TopBar title={`${total} waiting`} />
      {note && <p className="saved" role="status">{note}</p>}
      <a href={photo.url} target="_blank" rel="noreferrer" aria-label="Open the photo larger"><img className="to-name" src={photo.url} alt="Photo to name" /></a>
      <div className="pad stack roomy">
        <section className="stack">
          <h1>What is this?</h1>
          {region && <p>Seen somewhere around {region.name === region.country ? region.name : `${region.name}, ${region.country}`}.</p>}
          <PickAnimal key={photo.file} likely={likely} picked={picked} onPick={setPicked} />
          <button type="button" className="btn yellow" disabled={!picked || busy} onClick={() => answer(picked)}>{busy ? 'Saving' : picked ? `Save: ${picked === NO_ANIMAL ? 'no animal, or something else' : nameOf(picked)}` : 'Choose one first'}</button>
          <button type="button" className="btn outline" disabled={busy} onClick={() => answer(null)}>I cannot tell</button>
          <button type="button" className="link red" disabled={busy} onClick={() => { if (confirm('Take this photo away for everyone? Only do this if it shows a person, a home or a number plate.')) void answer('group:private') }}>It shows a person or an address</button>
          <p className="small">Only save a name when you are sure. A photo is used for training once two experts agree.</p>
        </section>
        <details><summary>What the app guessed</summary>{photo.results.slice(0, 3).map((g) => <GuessRow key={g.id} guess={g} />)}</details>
      </div>
    </Page>
  )
}
