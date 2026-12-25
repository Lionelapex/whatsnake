import { useEffect, useRef, useState } from 'react'
import safetyJson from '../../data/safety.json'
import { COUNTRIES, guessCountry } from '../lib/countries'
import { Icon, Page } from '../ui'
import { LearnLink } from './Learn'
import { Removers } from './Removers'
import { isConfigured } from '../lib/backend'

interface Contact { name: string; phone: string | null; url?: string | null; country: string; kind: 'poison' | 'ambulance' | 'remover'; note?: string | null; source: string; checked: string }
const safety = safetyJson as unknown as {
  emergency: Contact[]
  bite: { do: string[]; dont: string[] }
  spitInEyes: string[]
  seenSnake: string[]
  sources: string[]
}
function startCountry() {
  const saved = localStorage.getItem('country')
  if (saved && COUNTRIES[saved]) return saved
  return guessCountry(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '', navigator.language) ?? ''
}

/** 0861555777 reads as 0861 555 777. Short codes stay as they are. */
const spaced = (phone: string) =>
  phone.replace(/^\+27(\d{2})(\d{3})(\d{4})$/, '+27 $1 $2 $3').replace(/^\+(\d{3})(\d{4})(\d{4})$/, '+$1 $2 $3').replace(/^\+(2\d{2})(\d{3})(\d{4})$/, '+$1 $2 $3').replace(/^(0\d{3})(\d{3})(\d{3})$/, '$1 $2 $3')

function ContactLine({ c, first }: { c: Contact; first?: boolean }) {
  const href = c.phone ? `tel:${c.phone.replace(/[^\d+*#]/g, '')}` : c.url
  return (
    <div className="contact">
      {href && <a className={`btn ${first ? 'white big' : 'outline'}`} href={href} {...(c.phone ? {} : { target: '_blank', rel: 'noreferrer' })}>
        {c.phone && <Icon name="phone" />}<span>{c.name}{c.phone && <><br /><span className="num">{spaced(c.phone)}</span></>}</span>
      </a>}
      {c.note && <p className="small">{c.note}</p>}
    </div>
  )
}

const List = ({ items, ordered }: { items: string[]; ordered?: boolean }) => {
  const li = items.map((t) => <li key={t}>{t}</li>)
  return ordered ? <ol className="steps">{li}</ol> : <ul className="steps">{li}</ul>
}

export function Help({ section }: { section?: string }) {
  const [country, setCountry] = useState(startCountry)
  const remover = useRef<HTMLElement>(null)
  useEffect(() => { if (section === 'remover') remover.current?.scrollIntoView() }, [section])
  const here = safety.emergency.filter((c) => c.country === country)
  const urgent = here.filter((c) => c.kind !== 'remover')
  const removers = here.filter((c) => c.kind === 'remover')
  const checked = here.map((c) => c.checked).sort()[0]

  return (
    <Page at="help">
      <div className="help-top">
        <h1>Get to a hospital now</h1>
        {urgent.slice(0, 1).map((c) => <ContactLine key={c.name + c.phone} c={c} first />)}
        <label className="field">Country
          <select value={country} onChange={(e) => { setCountry(e.target.value); localStorage.setItem('country', e.target.value) }}>
            {!country && <option value="">Choose your country</option>}
            {Object.entries(COUNTRIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="pad stack roomy">
        {!country && <p>Choose your country above to see who to call. Do not wait for that: start going to the nearest hospital.</p>}
        {country && !urgent.length && <p>We have no checked number for this country yet. Go straight to the nearest hospital.</p>}
        <section><h2>While you go</h2><List items={safety.bite.do} ordered /></section>
        <section><h2>Do not</h2><List items={safety.bite.dont} /></section>
        {urgent.length > 1 && <section className="stack"><h2>Other numbers</h2>{urgent.slice(1).map((c) => <ContactLine key={c.name + c.phone} c={c} />)}</section>}
        <section><h2>Venom in the eyes</h2><List items={safety.spitInEyes} ordered /></section>
        <section ref={remover}><h2>There is a snake, nobody is bitten</h2><List items={safety.seenSnake} ordered /></section>
        <section className="stack"><h2>Find a snake remover</h2>
          <Removers country={country} />
          {removers.map((c) => <ContactLine key={c.name + c.phone} c={c} />)}
          {country && !removers.length && <p>We have no checked remover number for this country yet. Ask in a local snake group.</p>}
          {isConfigured && <a className="link" href="#/join">Do you remove snakes? Add your number for free</a>}
        </section>
        <section className="stack"><h2>Before it happens</h2><p>A first aid course teaches you what to do if someone is bitten.</p><LearnLink /></section>
        <details><summary>Where this advice comes from</summary>
          {checked && <p>These numbers were looked up from the pages below on {checked}. If one does not work, use the next one.</p>}
          <ul>{[...new Set([...safety.sources, ...here.map((c) => c.source)])].map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer">{u.replace(/^https?:\/\/(www\.)?/, '')}</a></li>)}</ul>
        </details>
      </div>
    </Page>
  )
}
