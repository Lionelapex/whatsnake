import { useEffect, useState } from 'react'
import * as backend from '../lib/backend'
import type { Remover } from '../lib/backend'
import { askPlace, phonePlace, type Place } from '../lib/place'
import { about, closest } from '../lib/removers'
import { Icon } from '../ui'

const COST = { free: 'Comes for free', fee: 'Charges a fee', depends: 'May charge a fee' }

/** Snake removers who signed up, the closest first. The phone sorts the list, so nobody learns where the person is. */
export function Removers({ country }: { country: string }) {
  const [list, setList] = useState<Remover[]>([])
  const [me, setMe] = useState<Place>()
  const [note, setNote] = useState('')
  useEffect(() => {
    backend.helpers.removers().then(setList)
    phonePlace().then((p) => p && setMe(p))
  }, [])
  if (!backend.isConfigured) return null

  const find = async () => {
    setNote('Looking')
    const p = await askPlace()
    setMe(p)
    setNote(p ? '' : 'Your phone did not share where you are.')
  }
  const near: (Remover & { km?: number })[] = me ? closest(list, me) : list.filter((r) => r.country === country).slice(0, 5)
  return (
    <>
      {near.length > 0 && <h3>{me ? 'Closest to you' : 'Signed up in this country'}</h3>}
      {near.map((r) => (
        <div className="contact" key={r.phone}>
          <a className="btn outline" href={`tel:${r.phone}`}><Icon name="phone" /><span>{r.name}<br /><span className="num">{r.phone}</span></span></a>
          <p className="small">{r.area}{r.km !== undefined && r.exact && `, ${about(r.km)}`}. {COST[r.charges ?? 'depends']}.</p>
        </div>
      ))}
      {near.length > 0 && <p className="small">These people signed up themselves. Ask about experience and cost before they come.</p>}
      {me && !near.length && <p>Nobody close to you has signed up yet. Use the numbers here, or ask in a local snake group.</p>}
      {!me && list.length > 0 && <button type="button" className="btn yellow" onClick={find}><Icon name="pin" />Find the closest to me</button>}
      {!me && note && <p role="status">{note}</p>}
    </>
  )
}
