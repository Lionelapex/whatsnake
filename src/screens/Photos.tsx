import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as backend from '../lib/backend'
import type { PublicPhotos } from '../lib/backend'
import { isSnake, nameOf } from '../lib/data'
import { NO_ANIMAL } from '../lib/decide'
import { go } from '../router'
import { Icon, Page, TopBar } from '../ui'

/** Photos from the app that everyone may see. They only move when somebody swipes. */
export default function Photos() {
  const [photos, setPhotos] = useState<PublicPhotos | null>()
  const [expert, setExpert] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const load = () => backend.helpers.publicPhotos().then((r) => setPhotos(r.ok ? r.data : null))
  useEffect(() => {
    void load()
    void backend.helpers.me().then((r) => setExpert(r.ok && r.data?.status === 'approved' && r.data.namesPhotos))
  }, [])
  const ask = () => expert ? go('name') : dialog.current?.showModal()
  const empty = photos && !photos.waiting.length && !photos.named.length

  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section className="stack">
          <h1>Photos from the app</h1>
          <p>Real photos that people took. Snake experts look at them and say what they show.</p>
        </section>
        {photos === undefined && <p role="status">Loading photos</p>}
        {photos === null && <div className="stack"><p>The photos did not load. Check your signal and try again.</p><button type="button" className="btn dark" onClick={load}>Try again</button></div>}
        {empty && <p className="notice">The first photos will show up here once an expert has looked at them.</p>}
        {photos && photos.named.length > 0 && (
          <section className="stack">
            <h2>Named by experts</h2>
            <p>Two experts agreed on each of these.</p>
            <Row label="Photos named by experts">{photos.named.map((p) => (
              <figure key={p.file}>
                <img src={p.url} alt="" loading="lazy" />
                <figcaption>
                  <span className="checked"><Icon name="tick" size={18} />Checked</span>
                  {isSnake(p.classId) ? <a href={`#/snakes/${p.classId}`}>{nameOf(p.classId)}</a> : <strong>{nameOf(p.classId)}</strong>}
                </figcaption>
              </figure>
            ))}</Row>
          </section>
        )}
        {photos && photos.waiting.length > 0 && (
          <section className="stack">
            <h2>Not sure yet</h2>
            <p>These still need a second expert. The name is only what the app guessed, so it can be wrong.</p>
            <Row label="Photos that still need an expert">{photos.waiting.map((p) => (
              <figure key={p.file}>
                <img src={p.url} alt="" loading="lazy" />
                <figcaption>{p.guess === NO_ANIMAL ? 'The app saw no animal' : <>App guess: {nameOf(p.guess)}</>}</figcaption>
              </figure>
            ))}</Row>
          </section>
        )}
        <section className="stack">
          <button type="button" className="btn yellow" onClick={ask}>I know what these are</button>
          <p className="small">Never use a photo here to decide that a snake is safe. Different snakes can look the same.</p>
        </section>
      </div>
      <dialog ref={dialog} className="ask-expert" aria-labelledby="expert-title" onClick={(e) => { if (e.target === dialog.current) dialog.current.close() }}>
        <div className="stack">
          <h2 id="expert-title">Are you a snake expert?</h2>
          <p>Help us check these photos. Signing up is free, and we approve every expert by hand. Then you see each photo in full and say what it is.</p>
          <a className="btn yellow" href="#/join">Yes, sign me up</a>
          <button type="button" className="btn outline" onClick={() => dialog.current?.close()}>No, just looking</button>
        </div>
      </dialog>
    </Page>
  )
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="photo-row" role="region" aria-label={label} tabIndex={0}>{children}</div>
