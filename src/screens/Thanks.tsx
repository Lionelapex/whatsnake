import { useEffect, useState } from 'react'
import { APP_NAME } from '../config'
import * as backend from '../lib/backend'
import type { Thanked } from '../lib/backend'
import { COUNTRIES } from '../lib/countries'
import { Icon, Page, TopBar } from '../ui'

export default function Thanks() {
  const [people, setPeople] = useState<Thanked[] | null>()
  const load = () => backend.helpers.thanks().then((r) => setPeople(r.ok ? r.data : null))
  useEffect(() => { void load() }, [])
  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section className="stack">
          <h1>Thank you</h1>
          <p>These people help build {APP_NAME}. Thank you to every one of you.</p>
        </section>
        <section>
          {people === undefined && <p role="status">Loading</p>}
          {people === null && <div className="stack"><p>The names did not load. Check your signal and try again.</p><button type="button" className="btn dark" onClick={load}>Try again</button></div>}
          {people?.map((p, i) => {
            const does = [p.removesSnakes && 'removes snakes', p.namesPhotos && (p.named > 1 ? `named ${p.named} photos` : 'names photos'), p.otherHelp && 'helps build the app'].filter(Boolean).join(', ')
            return (
              <div className="person" key={i}>
                {p.avatar ? <img className="face" src={p.avatar} alt="" width={64} height={64} /> : <span className="face"><Icon name="person" size={30} /></span>}
                <div>
                  <strong>{p.name}</strong>
                  <span>{COUNTRIES[p.country] ?? p.country}, {does}</span>
                  {p.link && <a href={p.link} target="_blank" rel="noreferrer nofollow ugc">{new URL(p.link).hostname.replace(/^www\./, '')}</a>}
                </div>
              </div>
            )
          })}
          {people?.length === 0 && <p>The first names will show up here soon. Yours could be one of them.</p>}
        </section>
        <section className="stack">
          <h2>And everyone who shared a photo</h2>
          <p>{APP_NAME} learned from photos that thousands of people shared on iNaturalist, and it keeps learning from the photos you check in the app.</p>
          <a className="btn yellow" href="#/join">{backend.helpers.helperKey() ? 'Change how I am shown' : 'Join in and get thanked'}</a>
        </section>
      </div>
    </Page>
  )
}
