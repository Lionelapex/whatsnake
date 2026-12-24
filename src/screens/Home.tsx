import { useRef } from 'react'
import { APP_NAME, FREE_CHECKS } from '../config'
import type { AppState } from '../App'
import { go } from '../router'
import { Icon, Page } from '../ui'
import { LearnLink } from './Learn'

const BODY = 'M430 60C300 10 250 120 330 170S400 300 250 290 20 250-30 350'

export function Home({ app }: { app: AppState }) {
  const file = useRef<HTMLInputElement>(null)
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
        <LearnLink />
      </div>
    </Page>
  )
}
