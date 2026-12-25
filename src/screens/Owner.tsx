import { useEffect, useState } from 'react'
import * as backend from '../lib/backend'
import type { FailReason, SignUp } from '../lib/backend'
import { COUNTRIES } from '../lib/countries'
import { Icon, Page, TopBar } from '../ui'

const STATUS = { waiting: 'Waiting for you', approved: 'Approved', refused: 'Refused' }

/** For the owner of the app: everybody who signed up. */
export default function Owner() {
  const [list, setList] = useState<SignUp[]>()
  const [why, setWhy] = useState<FailReason>()
  const load = async () => {
    const r = await backend.helpers.signUps()
    setWhy(r.ok ? undefined : r.reason)
    if (r.ok) setList(r.data)
  }
  useEffect(() => { void load() }, [])
  const decide = async (id: string, approve: boolean) => {
    const r = await backend.helpers.decide(id, approve)
    if (!r.ok) return alert('Not saved. Check your signal and try again.')
    void load()
  }
  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section className="stack">
          <h1>Sign-ups</h1>
          {why === 'offline' ? <><p>The list did not load.</p><button type="button" className="btn dark" onClick={load}>Try again</button></>
            : why ? <p>Only the owner of the app can open this page.</p>
            : <p>Call or message each person before you approve them. Ask what they do and how long they have done it. A remover's number shows to everyone once you approve.</p>}
        </section>
        {!why && !list && <p role="status">Loading</p>}
        {list?.length === 0 && <p>Nobody has signed up yet.</p>}
        {(['waiting', 'approved', 'refused'] as const).map((s) => {
          const some = list?.filter((x) => x.status === s) ?? []
          return some.length > 0 && (
            <section key={s}>
              <h2>{STATUS[s]} ({some.length})</h2>
              {some.map((x) => (
                <div className="signup" key={x.id}>
                  <div className="person">
                    {x.avatar && <img className="face" src={x.avatar} alt="" width={64} height={64} />}
                    <div><strong>{x.name}</strong><span>{x.area}, {COUNTRIES[x.country] ?? x.country}</span>
                      <span>{[x.removesSnakes && 'Removes snakes', x.namesPhotos && `Names photos (${x.named} so far)`, x.otherHelp && 'Helps in another way', x.thankMe && 'Wants to be thanked'].filter(Boolean).join('. ')}</span></div>
                  </div>
                  {x.about && <p>{x.about}</p>}
                  {x.link && <a href={x.link} target="_blank" rel="noreferrer nofollow">{x.link}</a>}
                  {x.phone && <div className="pair">
                    <a className="btn outline" href={`tel:${x.phone}`}><Icon name="phone" />Call</a>
                    <a className="btn outline" href={`https://wa.me/${x.phone.slice(1)}`} target="_blank" rel="noreferrer">WhatsApp</a>
                  </div>}
                  <div className="pair">
                    {s !== 'approved' && <button type="button" className="btn dark" onClick={() => decide(x.id, true)}>Approve</button>}
                    {s !== 'refused' && <button type="button" className="btn outline" onClick={() => { if (s === 'waiting' || confirm(`Take ${x.name} off the app?`)) void decide(x.id, false) }}>{s === 'approved' ? 'Take off' : 'Refuse'}</button>}
                  </div>
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </Page>
  )
}
