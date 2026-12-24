import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as backend from './lib/backend'
import { classify, warmUp } from './lib/classifier'
import { dangerOf, isDangerous, isSnake } from './lib/data'
import { addCheck, updateCheck } from './lib/history'
import { go, useRoute } from './router'
import { Camera } from './screens/Camera'
import { Help } from './screens/Help'
import { Home } from './screens/Home'
import { Me } from './screens/Me'
import { Result } from './screens/Result'
import { Review } from './screens/Review'
import { SignIn } from './screens/SignIn'
import { Snakes, SpeciesPage } from './screens/Snakes'

const Admin = lazy(() => import('./screens/Admin'))

type Source = 'camera' | 'upload'
export interface AppState {
  photo: { canvas: HTMLCanvasElement; source: Source } | null
  lastPhoto: { id: string; url: string } | null
  signedIn: boolean
  canSignIn: boolean
  isAdmin: boolean
  /** null = no limit */
  checksLeft: number | null
  review(image: File | HTMLCanvasElement, source: Source): Promise<void>
  check(square: HTMLCanvasElement): Promise<void>
}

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

function shrink(src: HTMLCanvasElement, max: number, quality: number): string {
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * scale)
  c.height = Math.round(src.height * scale)
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', quality)
}

export function App() {
  const [page, arg] = useRoute()
  const [photo, setPhoto] = useState<AppState['photo']>(null)
  const [lastPhoto, setLastPhoto] = useState<AppState['lastPhoto']>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [used, setUsed] = useState(() => backend.freeScansUsed())
  const [badFile, setBadFile] = useState(false)
  const { allowed, remaining: checksLeft } = backend.scanAllowance({ used, signedIn, signInAvailable: backend.isConfigured })
  const locked = !allowed
  const lockedRef = useRef(locked)
  lockedRef.current = locked

  useEffect(() => {
    if (!backend.isConfigured) return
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
    setPhoto({ canvas, source })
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
    if (backend.isConfigured && !signedIn) setUsed(backend.countFreeScan())
    void backend
      .recordScan({ results: best.slice(0, 5), dangerFlag: riskShare >= labels.thresholds.danger, source: photo?.source ?? 'upload', modelVersion: labels.version })
      .then((r) => { if (r.ok) updateCheck(id, { scanId: r.data.id }) })
    go(`result/${id}`)
  }, [photo, signedIn])

  const app: AppState = useMemo(
    () => ({ photo, lastPhoto, signedIn, isAdmin, checksLeft, canSignIn: backend.isConfigured, review, check }),
    [photo, lastPhoto, signedIn, isAdmin, checksLeft, review, check],
  )

  const screen = () => {
    switch (page) {
      case 'camera': return <Camera app={app} />
      case 'review': return <Review app={app} />
      case 'result': return <Result key={arg} app={app} id={arg} />
      case 'snakes': return arg ? <SpeciesPage id={arg} /> : <Snakes />
      case 'help': return <Help section={arg} />
      case 'me': return <Me app={app} />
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
