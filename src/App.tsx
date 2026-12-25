import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as backend from './lib/backend'
import { SIGN_IN_ON } from './config'
import { classify, warmUp } from './lib/classifier'
import { agree, agreement } from './lib/consent'
import { dangerOf, isDangerous, isSnake } from './lib/data'
import { NO_ANIMAL } from './lib/decide'
import { addCheck, updateCheck } from './lib/history'
import { askForPlace, phonePlace, placeInJpeg, type Place } from './lib/place'
import { go, useRoute } from './router'
import { Camera } from './screens/Camera'
import { Contact } from './screens/Contact'
import { Help } from './screens/Help'
import { Learn } from './screens/Learn'
import { Home } from './screens/Home'
import { Me } from './screens/Me'
import { Result } from './screens/Result'
import { Review } from './screens/Review'
import { SignIn } from './screens/SignIn'
import { Terms, Welcome } from './screens/Sharing'
import { Snakes, SpeciesPage } from './screens/Snakes'

const Map = lazy(() => import('./screens/Map'))
const Admin = lazy(() => import('./screens/Admin'))
const Join = lazy(() => import('./screens/Join'))
const Photos = lazy(() => import('./screens/Photos'))
const Thanks = lazy(() => import('./screens/Thanks'))
const Owner = lazy(() => import('./screens/Owner'))
const NamePhotos = lazy(() => import('./screens/NamePhotos'))

type Source = 'camera' | 'upload'
export interface AppState {
  photo: { canvas: HTMLCanvasElement; source: Source; place?: Place } | null
  lastPhoto: { id: string; url: string } | null
  signedIn: boolean
  canSignIn: boolean
  isAdmin: boolean
  /** null = no limit */
  checksLeft: number | null
  review(image: File | HTMLCanvasElement, source: Source): Promise<void>
  check(square: HTMLCanvasElement): Promise<void>
}

const canSignIn = backend.isConfigured && SIGN_IN_ON
const PENDING = 'pending-photo'
const MAX_SIDE = 2400

async function toCanvas(image: File | Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(image)
  try {
    const img = new Image()
    img.src = url
    await img.decode() // the browser applies the photo's rotation tag
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale)
    c.height = Math.round(img.naturalHeight * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

function resize(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * scale)
  c.height = Math.round(src.height * scale)
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, 0, 0, c.width, c.height)
  return c
}
const shrink = (src: HTMLCanvasElement, max: number, quality: number) => resize(src, max).toDataURL('image/jpeg', quality)
/** Drawn again from pixels, so the file carries no location or camera details. */
const toJpeg = (src: HTMLCanvasElement) => new Promise<Blob | null>((done) => resize(src, 1024).toBlob(done, 'image/jpeg', 0.85))

export function App() {
  const [page, arg] = useRoute()
  const [photo, setPhoto] = useState<AppState['photo']>(null)
  const [lastPhoto, setLastPhoto] = useState<AppState['lastPhoto']>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [used, setUsed] = useState(() => backend.freeScansUsed())
  const [badFile, setBadFile] = useState(false)
  const [agreed, setAgreed] = useState(() => !backend.isConfigured || !!agreement())
  const { allowed, remaining: checksLeft } = backend.scanAllowance({ used, signedIn, signInAvailable: canSignIn })
  const locked = !allowed
  const lockedRef = useRef(locked)
  lockedRef.current = locked

  useEffect(() => {
    if (!canSignIn) return
    return backend.onAuthChange(async (user) => {
      setSignedIn(!!user)
      setIsAdmin(user ? await backend.isAdmin() : false)
      if (!user) return
      // Come back to the photo that was waiting when Google sign-in took over the page.
      const waiting = sessionStorage.getItem(PENDING)
      if (waiting) {
        sessionStorage.removeItem(PENDING)
        const { url, source } = JSON.parse(waiting)
        setPhoto({ canvas: await toCanvas(await (await fetch(url)).blob()), source })
        go('review')
      }
    })
  }, [])

  // Get the model early on a good connection, so it is there when it matters.
  useEffect(() => {
    const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (c?.saveData || /2g|3g/.test(c?.effectiveType ?? '')) return
    const t = setTimeout(() => warmUp().catch(() => {}), 2500)
    return () => clearTimeout(t)
  }, [])

  const review = useCallback(async (image: File | HTMLCanvasElement, source: Source) => {
    let canvas: HTMLCanvasElement
    try {
      canvas = image instanceof HTMLCanvasElement ? image : await toCanvas(image)
      setBadFile(false)
    } catch {
      setBadFile(true)
      return
    }
    if (lockedRef.current) {
      try {
        sessionStorage.setItem(PENDING, JSON.stringify({ url: shrink(canvas, 1600, 0.85), source }))
      } catch { /* no room: they can pick the photo again after signing in */ }
      return go('signin/limit')
    }
    // The place inside the file is where the photo was taken, which may not be where the person is now.
    const place = image instanceof File ? placeInJpeg(await image.slice(0, 256 * 1024).arrayBuffer()) : undefined
    setPhoto({ canvas, source, place })
    go('review')
  }, [])

  const check = useCallback(async (square: HTMLCanvasElement) => {
    const { guesses, labels } = await classify(square)
    const best = guesses.slice().sort((a, b) => b.p - a.p)
    const risk = guesses.filter((g) => isSnake(g.id) && isDangerous(dangerOf(g.id)))
    const riskShare = risk.reduce((s, g) => s + g.p, 0)
    const id = crypto.randomUUID()
    // Keep every dangerous option above 1% so the saved result says the same thing later.
    const keep = [...new Set([...best.slice(0, 8), ...risk.filter((g) => g.p >= 0.01)])]
    addCheck({ id, at: Date.now(), thumb: shrink(square, 200, 0.75), guesses: keep })
    setLastPhoto({ id, url: shrink(square, 1024, 0.88) })
    if (canSignIn && !signedIn) setUsed(backend.countFreeScan())
    const source = photo?.source ?? 'upload'
    const results = best.slice(0, 5)
    const terms = agreement()
    const recorded = !terms ? undefined : backend
      .recordScan({ results, dangerFlag: riskShare >= labels.thresholds.danger, source, modelVersion: labels.version })
      .then((r) => {
        if (r.ok) updateCheck(id, { scanId: r.data.id })
        return r.ok ? r.data.id : undefined
      })
      .catch(() => undefined)
    // Never a picture without an animal in it: that is most likely a mistake.
    if (backend.isConfigured && terms && best[0].id !== NO_ANIMAL)
      void Promise.all([recorded, toJpeg(square), photo?.place ?? (source === 'camera' ? phonePlace() : undefined)])
        .then(async ([scanId, image, place]) => {
          if (!image) return
          const r = await backend.sharePhoto({ image, scanId, results, source, modelVersion: labels.version, consentVersion: terms.version, consentedAt: terms.at, place })
          if (r.ok) updateCheck(id, { shared: r.data.status })
        })
        .catch(() => {}) // sharing must never get in the way of a result
    go(`result/${id}`)
  }, [photo, signedIn])

  const app: AppState = useMemo(
    () => ({ photo, lastPhoto, signedIn, isAdmin, checksLeft, canSignIn, review, check }),
    [photo, lastPhoto, signedIn, isAdmin, checksLeft, review, check],
  )

  const open = ['help', 'snakes', 'map', 'terms', 'learn', 'join', 'name', 'photos', 'thanks', 'contact', 'owner'].includes(page)
  if (!agreed && !open) return <Welcome onAgree={() => { agree(); setAgreed(true); askForPlace() }} />

  const screen = () => {
    switch (page) {
      case 'camera': return <Camera app={app} />
      case 'review': return <Review app={app} />
      case 'result': return <Result key={arg} app={app} id={arg} />
      case 'snakes': return arg ? <SpeciesPage id={arg} /> : <Snakes />
      case 'map': return <Suspense fallback={null}><Map id={arg} /></Suspense>
      case 'help': return <Help section={arg} />
      case 'me': return <Me app={app} />
      case 'learn': return <Learn />
      case 'terms': return <Terms />
      case 'join': return <Suspense fallback={null}><Join arg={arg} /></Suspense>
      case 'name': return <Suspense fallback={null}><NamePhotos /></Suspense>
      case 'photos': return <Suspense fallback={null}><Photos /></Suspense>
      case 'thanks': return <Suspense fallback={null}><Thanks /></Suspense>
      case 'owner': return <Suspense fallback={null}><Owner /></Suspense>
      case 'contact': return <Contact />
      case 'signin': return <SignIn limit={arg === 'limit'} />
      case 'admin': return <Suspense fallback={null}><Admin allowed={isAdmin} /></Suspense>
      default: return <Home app={app} />
    }
  }
  return (
    <>
      {badFile && <p className="toast" role="alert" onClick={() => setBadFile(false)}>That file could not be opened as a photo. Try a JPG or PNG.</p>}
      {screen()}
    </>
  )
}
