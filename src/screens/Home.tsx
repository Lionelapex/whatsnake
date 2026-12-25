import { useEffect, useRef, useState } from 'react'
import { APP_NAME, FREE_CHECKS, STILL_LEARNING } from '../config'
import type { AppState } from '../App'
import { getLabels, NoModelError } from '../lib/classifier'
import { isConfigured } from '../lib/backend'
import { go } from '../router'
import { Icon, Page } from '../ui'
import { LearnLink } from './Learn'

const BODY = 'M430 60C300 10 250 120 330 170S400 300 250 290 20 250-30 350'

export function Home({ app }: { app: AppState }) {
  const file = useRef<HTMLInputElement>(null)
  const [noModel, setNoModel] = useState(false)
  useEffect(() => { getLabels().catch((e) => setNoModel(e instanceof NoModelError)) }, [])
  return (
    <Page at="identify" className="home">
      <div className="hero">
        <svg className="hero-snake" aria-hidden="true" viewBox="0 0 390 420" preserveAspectRatio="xMaxYMin slice">
          <path d={BODY} className="body" />
          <path d={BODY} className="bands" />
          <path d={BODY} className="spine" />
        </svg>
        <header>
          <strong>{APP_NAME}</strong>
          <a className="round" href="#/me" aria-label="My checks and account"><Icon name="person" /></a>
        </header>
        <div className="hero-words">
          <h1>What snake<br />is that?</h1>
          <p>Stay at least 5 metres back. Zoom in instead of moving closer.</p>
        </div>
      </div>
      <div className="stack pad">
        {noModel && <p className="notice">Photo checking is not ready yet. We are training it now. You can already look up snakes and get bite help.</p>}
        <button type="button" className="btn yellow big" onClick={() => go('camera')}><Icon name="camera" size={28} />Take a photo</button>
        <button type="button" className="btn outline" onClick={() => file.current?.click()}><Icon name="picture" />Upload a photo</button>
        <input ref={file} hidden type="file" accept="image/*" onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) app.review(f, 'upload')
        }} />
        <p className="small centre">
          {app.checksLeft === null
            ? 'Free, and works for other animals too.'
            : app.checksLeft > 0
              ? `${app.checksLeft} of ${FREE_CHECKS} checks left before you sign in. Works for other animals too.`
              : 'Sign in, free, to keep checking photos.'}
        </p>
        {!noModel && STILL_LEARNING && <p className="notice"><strong>Test version.</strong> {APP_NAME} is still learning and can be wrong, even about dangerous snakes. Never use it to decide if a snake is safe.</p>}
        {isConfigured && <a className="btn outline" href="#/photos"><Icon name="eye" />Photos from the app</a>}
        <LearnLink />
      </div>
    </Page>
  )
}
