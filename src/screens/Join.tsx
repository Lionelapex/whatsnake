import { useEffect, useState, type FormEvent } from 'react'
import * as backend from '../lib/backend'
import type { HelperForm, MyHelper } from '../lib/backend'
import { APP_NAME } from '../config'
import { COUNTRIES, guessCountry } from '../lib/countries'
import { askPlace } from '../lib/place'
import { boxAround, inCountry } from '../lib/regions'
import { cleanLink, cleanPhone, DIAL } from '../lib/removers'
import { go } from '../router'
import { Page, TopBar } from '../ui'

const { helpers } = backend
const here = guessCountry(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '', navigator.language) ?? ''
const EMPTY: HelperForm = { name: '', phone: here ? `+${DIAL[here]} ` : '', country: here, area: '', about: '', removesSnakes: false, namesPhotos: false, otherHelp: false, thankMe: false, link: '', avatar: null, charges: 'free' }
const WHY: Record<string, string> = {
  offline: 'There is no signal. Your answers are still here, so try again later.',
  rate_limited: 'Too many people are signing up right now. Please try again in an hour.',
}

/** Free sign-up for snake removers and people who know snakes. */
export default function Join({ arg }: { arg?: string }) {
  const [mine, setMine] = useState<MyHelper | null>()
  const [edit, setEdit] = useState(false)
  const [failed, setFailed] = useState(false)
  const load = () => helpers.me().then((r) => { setFailed(!r.ok); if (r.ok) setMine(r.data) })
  useEffect(() => {
    // A private link from the person's other phone.
    if (arg && helpers.useHelperKey(arg)) history.replaceState(null, '', '#/join')
    void load()
  }, [arg])

  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        {!backend.isConfigured ? <h1>Signing up is not switched on in this copy of the app</h1>
          : failed ? <><h1>This page needs signal</h1><button type="button" className="btn dark" onClick={load}>Try again</button></>
          : mine === undefined ? <p role="status">Loading</p>
          : mine && !edit ? <Mine me={mine} onEdit={() => setEdit(true)} onGone={() => setMine(null)} />
          : <Form start={mine ?? EMPTY} again={!!mine} onDone={() => { setEdit(false); void load(); scrollTo(0, 0) }} />}
      </div>
    </Page>
  )
}

function Mine({ me, onEdit, onGone }: { me: MyHelper; onEdit(): void; onGone(): void }) {
  const [note, setNote] = useState('')
  const link = `${location.href.split('#')[0]}#/join/${helpers.helperKey()}`
  const does = [me.removesSnakes && 'Removes snakes', me.namesPhotos && 'Names snakes in photos', me.otherHelp && 'Helps in another way'].filter(Boolean).join('. ')
  return (
    <>
      <section className="stack">
        <h1>{me.status === 'approved' ? 'You are in. Thank you.' : me.status === 'refused' ? 'We could not approve this' : 'Thank you for signing up'}</h1>
        {me.status === 'waiting' && <p>We check every sign-up by hand{me.phone && ' '}{me.phone && <>and may call or message you on {me.phone} first</>}. Open this page again to see if you are approved.</p>}
        {me.status === 'refused' && <p>If you think this is a mistake, ask on our project page.</p>}
        {me.status === 'approved' && me.removesSnakes && <p>People close to {me.area} can now find your number under Bite help.</p>}
        {me.status === 'approved' && me.namesPhotos && <><p>{me.named ? `You looked at ${me.named} photo${me.named === 1 ? '' : 's'} so far.` : 'Your first photos are ready.'}</p><a className="btn yellow" href="#/name">Name photos</a></>}
      </section>
      {me.isOwner && <a className="btn dark" href="#/owner">Approve sign-ups</a>}
      <section className="stack">
        <h2>Your sign-up</h2>
        <p>{me.name}{me.phone && `, ${me.phone}`}<br />{me.area}, {COUNTRIES[me.country]}<br />{does}</p>
        {me.thankMe && <a className="link" href="#/thanks">See the Thank you page</a>}
        {me.status !== 'refused' && <button type="button" className="btn outline" onClick={onEdit}>Change it</button>}
        <button type="button" className="link" onClick={() => navigator.clipboard.writeText(link).then(() => setNote('Copied. Open the link on your other phone. Do not share it: whoever has it can change your sign-up.'), () => setNote('Copying did not work on this phone.'))}>Copy a private link for my other phone</button>
        <button type="button" className="link red" onClick={async () => {
          if (!confirm('Remove your sign-up? Your number disappears from the app, and names you gave to photos that are still open are removed.')) return
          const r = await helpers.leave()
          r.ok ? onGone() : setNote('Not removed. Check your signal and try again.')
        }}>Remove my sign-up</button>
        {note && <p role="status">{note}</p>}
      </section>
    </>
  )
}

/** Square and small, made on the phone. This also drops the place that a camera saves inside a photo. */
async function smallPicture(file: File): Promise<string | null> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const side = Math.min(img.width, img.height)
    const c = document.createElement('canvas')
    c.width = c.height = 160
    c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160)
    const data = c.toDataURL('image/jpeg', 0.8)
    return data.length <= 40000 ? data : c.toDataURL('image/jpeg', 0.5)
  } catch {
    return null
  }
}

function Form({ start, again, onDone }: { start: HelperForm; again: boolean; onDone(): void }) {
  const [f, setF] = useState(start)
  const [region, setRegion] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (part: Partial<HelperForm>) => setF((x) => ({ ...x, ...part }))
  const regions = f.country ? inCountry(COUNTRIES[f.country]) : []

  const chooseCountry = (country: string) => {
    const onlyCode = !f.phone.replace(/^\+\d{0,3}\s*$/, '')
    set({ country, place: undefined, ...(onlyCode && { phone: `+${DIAL[country]} ` }) })
    setRegion('')
  }
  const useHere = async () => {
    setBusy(true)
    const p = await askPlace()
    setBusy(false)
    if (p) set({ place: { lat: Math.round(p.lat * 10) / 10, lon: Math.round(p.lon * 10) / 10, from: 'phone' } })
    setProblem(p ? '' : 'Your phone did not share where you are. You can choose your province or country instead.')
  }
  const middle = (id: string): HelperForm['place'] => {
    const list = id ? regions.filter((r) => r.id === id) : regions
    if (!list.length) return undefined
    const b = boxAround(list)
    return { lat: Math.round(-(b.y + b.h / 2) / 10) / 10, lon: Math.round((b.x + b.w / 2) / 10) / 10, from: 'area' }
  }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const onlyCode = /^\+?\d{0,3}\s*$/.test(f.phone)
    const phone = onlyCode ? '' : cleanPhone(f.phone)
    const link = f.thankMe && f.link.trim() ? cleanLink(f.link) : ''
    const place = f.place ?? middle(region)
    const wrong = !f.removesSnakes && !f.namesPhotos && !f.otherHelp ? 'Choose at least one way to help.'
      : f.name.trim().length < 2 ? 'Fill in your name.'
      : !f.country ? 'Choose your country.'
      : phone === null || (!phone && (f.removesSnakes || f.namesPhotos)) ? 'Write your phone number with the country code, such as +27 82 123 4567.'
      : f.area.trim().length < 2 ? 'Fill in your town or area.'
      : f.removesSnakes && !place ? 'Tap the button to add where you work from.'
      : link === null ? 'The link does not look like a web address. Copy it from your browser, such as facebook.com/your.name.'
      : ''
    setProblem(wrong)
    if (wrong || phone === null || link === null) return
    setBusy(true)
    const r = await helpers.join({ ...f, name: f.name.trim(), area: f.area.trim(), about: f.about.trim(), phone, link, place })
    setBusy(false)
    if (r.ok) onDone()
    else setProblem(WHY[r.reason] ?? 'It was not saved. Please try again.')
  }

  return (
    <form className="stack roomy" onSubmit={send} noValidate>
      <div className="stack">
        <h1>{again ? 'Change your sign-up' : 'Join in and help'}</h1>
        <p>{again ? 'We check every change before it shows in the app.' : 'It is free, and there is no password to remember. We check every sign-up by hand.'}</p>
      </div>
      <fieldset>
        <legend>How do you want to help?</legend>
        <label className="tickbox"><input type="checkbox" checked={f.removesSnakes} onChange={(e) => set({ removesSnakes: e.target.checked })} /><span><strong>I remove snakes</strong>People near me can find my number in the app and call me.</span></label>
        <label className="tickbox"><input type="checkbox" checked={f.namesPhotos} onChange={(e) => set({ namesPhotos: e.target.checked })} /><span><strong>I can name snakes from photos</strong>I look at photos from the app and say what they show. This trains the app.</span></label>
        <label className="tickbox"><input type="checkbox" checked={f.otherHelp} onChange={(e) => set({ otherHelp: e.target.checked })} /><span><strong>I help in another way</strong>Such as code, photos, translations or telling people about the app.</span></label>
      </fieldset>
      <label className="field">Your name, or the name of your service
        <input value={f.name} maxLength={80} autoComplete="name" onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label className="field">Country
        <select value={f.country} onChange={(e) => chooseCountry(e.target.value)}>
          <option value="" disabled>Choose your country</option>
          {Object.entries(COUNTRIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field">{f.removesSnakes || f.namesPhotos ? 'Phone number, with the country code' : 'Phone number, if you want to give one'}
        <input type="tel" value={f.phone} maxLength={30} autoComplete="tel" onChange={(e) => set({ phone: e.target.value })} />
      </label>
      <label className="field">Town or area where you work
        <input value={f.area} maxLength={80} placeholder="Such as Durban north" onChange={(e) => set({ area: e.target.value })} />
      </label>
      {f.removesSnakes && (
        <>
          <fieldset>
            <legend>Where do you work from?</legend>
            <p className="small">We use this to show you to people close by. It is rounded to about 11 km, so it does not show your home.</p>
            <button type="button" className="btn outline" disabled={busy} onClick={useHere}>{f.place?.from === 'phone' ? 'Place added. Tap to renew it' : 'Use where I am now'}</button>
            {f.place?.from !== 'phone' && regions.length > 1 && (
              <label className="field">Or choose your province
                <select value={region} onChange={(e) => { setRegion(e.target.value); set({ place: undefined }) }}>
                  <option value="">Whole country</option>
                  {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            )}
          </fieldset>
          <label className="field">Do you charge for coming out?
            <select value={f.charges} onChange={(e) => set({ charges: e.target.value as HelperForm['charges'] })}>
              <option value="free">No, it is free</option><option value="depends">It depends</option><option value="fee">Yes</option>
            </select>
          </label>
        </>
      )}
      <label className="field">{f.removesSnakes || f.namesPhotos ? 'How do you know snakes? (only we see this)' : 'How do you help? (only we see this)'}
        <textarea value={f.about} maxLength={500} rows={4} placeholder="Such as courses, years of work, or a group you belong to" onChange={(e) => set({ about: e.target.value })} />
      </label>
      <fieldset>
        <legend>The Thank you page</legend>
        <label className="tickbox"><input type="checkbox" checked={f.thankMe} onChange={(e) => set({ thankMe: e.target.checked })} /><span><strong>Thank me by name</strong>Everyone can see your name, your country and how you help.</span></label>
        {f.thankMe && (
          <>
            <label className="field">Link to your page, if you want
              <input value={f.link} maxLength={200} inputMode="url" autoCapitalize="none" placeholder="Such as facebook.com/your.name" onChange={(e) => set({ link: e.target.value })} />
            </label>
            <div className="face-row">
              {f.avatar && <img className="face" src={f.avatar} alt="Your picture" width={72} height={72} />}
              <label className="btn outline">{f.avatar ? 'Choose another picture' : 'Add your picture, if you want'}
                <input hidden type="file" accept="image/*" onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  const avatar = await smallPicture(file)
                  avatar ? set({ avatar }) : setProblem('That picture could not be opened. Try another one.')
                }} />
              </label>
              {f.avatar && <button type="button" className="link red" onClick={() => set({ avatar: null })}>Remove it</button>}
            </div>
          </>
        )}
      </fieldset>
      <div className="stack">
        <p className="small">{f.removesSnakes ? 'Once approved, your name, number, area and rough place are public in the app. ' : `Your number stays private. Only the people who run ${APP_NAME} see it. `}{f.namesPhotos && 'Photos you see here are private. Do not save them, share them or show them to others. '}You can remove your sign-up at any time.</p>
        {problem && <p role="alert"><strong>{problem}</strong></p>}
        <button type="submit" className="btn yellow big" disabled={busy}>{busy ? 'One moment' : again ? 'Save the change' : 'Agree and sign up'}</button>
        {again && <button type="button" className="link" onClick={() => { onDone(); go('join') }}>Cancel</button>}
      </div>
    </form>
  )
}
