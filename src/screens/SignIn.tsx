import { useState } from 'react'
import { FREE_CHECKS } from '../config'
import * as backend from '../lib/backend'
import { BittenLink, Page, TopBar } from '../ui'

export function SignIn({ limit }: { limit: boolean }) {
  const [error, setError] = useState('')
  return (
    <Page at="identify">
      <TopBar title={limit ? 'Free checks used' : 'Sign in'} />
      <div className="pad stack roomy fill">
        {limit && (
          <svg className="scales three" aria-hidden="true" viewBox="0 0 39 20" preserveAspectRatio="none">
            {[0, 1, 2].map((i) => <path key={i} className="on yellow" d={`M${i * 12} 1h9q5 9 0 18h-9q5-9 0-18z`} />)}
          </svg>
        )}
        <h1>{limit ? 'Sign in to keep checking' : 'Sign in'}</h1>
        <p>{limit && `You have used your ${FREE_CHECKS} checks without an account. `}Signing in is free, and there is nothing to pay later.</p>
        <button type="button" className="btn dark" onClick={async () => {
          const r = await backend.signInWithGoogle()
          if (!r.ok) setError('Google sign-in did not open. Check your signal and try again.')
        }}>Continue with Google</button>
        {error && <p className="notice" role="alert">{error}</p>}
        <p className="small">Google shares your name and email address with this app. We also save when you joined and which species you checked. Your photos stay on your phone.</p>
        <div className="stack push">
          <p><strong>Emergency? You never need to sign in for this.</strong></p>
          <BittenLink />
        </div>
      </div>
    </Page>
  )
}
