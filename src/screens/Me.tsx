import { useEffect, useState } from 'react'
import type { AppState } from '../App'
import { APP_NAME, REPO_URL } from '../config'
import * as backend from '../lib/backend'
import { getLabels, type Labels } from '../lib/classifier'
import { nameOf } from '../lib/data'
import { percent } from '../lib/decide'
import { clearChecks, listChecks } from '../lib/history'
import { Page, TopBar } from '../ui'

interface InstallEvent extends Event { prompt(): Promise<void> }
let installEvent: InstallEvent | null = null
if (typeof window !== 'undefined')
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent })

const pct = (v: unknown) => (typeof v === 'number' ? `${Math.round(v * 100)}%` : null)

export function Me({ app }: { app: AppState }) {
  const [checks, setChecks] = useState(listChecks)
  const [labels, setLabels] = useState<Labels | null>(null)
  const [message, setMessage] = useState('')
  const [sharedCount, setSharedCount] = useState(backend.sharedPhotoCount)
  const [shareNote, setShareNote] = useState('')
  useEffect(() => { getLabels().then(setLabels).catch(() => {}) }, [])
  const installed = matchMedia('(display-mode: standalone)').matches
  const isIos = /iPhone|iPad/.test(navigator.userAgent)
  const top1 = pct(labels?.metrics.top1)
  const top3 = pct(labels?.metrics.top3)

  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section>
          <h1>My checks</h1>
          {!checks.length && <p>Snakes you check will be listed here, on this phone only.</p>}
          {checks.map((c) => {
            const best = c.guesses.reduce((a, b) => (b.p > a.p ? b : a))
            return (
              <a className="species" key={c.id} href={`#/result/${c.id}`}>
                <img src={c.thumb} alt="" width={84} height={84} />
                <span className="species-name"><strong>{nameOf(best.id)}</strong><span>{new Date(c.at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long' })}</span></span>
                <strong className="num">{percent(best.p)}</strong>
              </a>
            )
          })}
          {checks.length > 0 && <button type="button" className="link" onClick={() => { if (confirm('Remove all checks from this phone?')) { clearChecks(); setChecks([]) } }}>Remove all from this phone</button>}
        </section>

        {!installed && (
          <section className="stack">
            <h2>Put {APP_NAME} on your home screen</h2>
            {installEvent
              ? <button type="button" className="btn yellow" onClick={() => installEvent?.prompt()}>Install the app</button>
              : <p>{isIos ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open your browser menu, then tap Install app or Add to Home screen.'}</p>}
          </section>
        )}

        {backend.isConfigured && (
          <section className="stack">
            <h2>Photos you sent</h2>
            <p>{sharedCount ? `You sent ${sharedCount === 1 ? '1 photo' : `${sharedCount} photos`} to help ${APP_NAME} learn. Thank you.` : `Photos you check help ${APP_NAME} learn.`}</p>
            {sharedCount > 0 && <button type="button" className="link red" onClick={async () => {
              if (!confirm('Remove every photo you sent from this phone?')) return
              const r = await backend.withdrawMyPhotos()
              setSharedCount(backend.sharedPhotoCount())
              setShareNote(r.ok ? 'Done. We no longer use those photos, and the picture files will be deleted soon.' : 'Your photos were not removed. Check your signal and try again.')
            }}>Remove photos I sent</button>}
            {shareNote && <p role="status">{shareNote}</p>}
            <a className="link" href="#/terms">Read the terms</a>
          </section>
        )}

        {backend.isConfigured && (
          <section className="stack">
            <h2>Join in</h2>
            <p>Snake removers can add their number for free. Experts can help name photos. Everyone who helps can be thanked by name.</p>
            <a className="btn outline" href="#/join">{backend.helpers.helperKey() ? 'See my sign-up' : 'Sign up'}</a>
            <a className="link" href="#/photos">See photos from the app</a>
            <a className="link" href="#/thanks">People who help</a>
          </section>
        )}

        {app.canSignIn && <section className="stack">
          <h2>Account</h2>
          {!app.signedIn && <a className="btn dark" href="#/signin">Sign in</a>}
          {app.signedIn && (
            <>
              {app.isAdmin && <a className="btn outline" href="#/admin">See who is using the app</a>}
              <button type="button" className="btn outline" onClick={() => backend.signOut()}>Sign out</button>
              <button type="button" className="link red" onClick={async () => {
                if (!confirm('Delete your account and all your saved checks? This cannot be undone.')) return
                const r = await backend.deleteAccount()
                if (r.ok) clearChecks()
                setChecks(listChecks())
                setMessage(r.ok ? 'Your account was deleted.' : 'Your account was not deleted. Check your signal and try again.')
              }}>Delete my account</button>
            </>
          )}
          {message && <p role="status">{message}</p>}
        </section>}

        <section className="stack">
          <h2>How it works, and how often it is wrong</h2>
          <p>Your phone compares the photo with {labels ? labels.classes.length : 'many'} kinds of snakes and other animals. {backend.isConfigured ? 'A copy is then sent to us to help the app learn.' : 'The photo is not sent anywhere.'}</p>
          {top1 && top3 && <p>On test photos it had never seen, the first answer was right {top1} of the time, and the right answer was in the first three {top3} of the time. Phone photos of a snake in long grass will do worse.</p>}
          <p>It does not know every dangerous snake in Africa. Some rare ones are missing.</p>
          <p>Never use it to decide that a snake is safe to touch, or how to treat a bite.</p>
          <p className="small">Built with photos shared by iNaturalist observers. Free and open source.{REPO_URL && <> <a href={REPO_URL}>See the source code</a></>}</p>
          <p>Developed by <a href="https://github.com/Lionelapex">Lionel</a>. <a href="about/story/">Why I built it</a></p>
          <a className="link" href="#/contact">Get in touch</a>
        </section>
      </div>
    </Page>
  )
}
