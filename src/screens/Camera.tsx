import { useEffect, useRef, useState } from 'react'
import type { AppState } from '../App'
import { abilities, createTuner, focusDistance, focusPoint, type Abilities, type CameraCaps } from '../lib/cameraControls'
import { openCamera, releaseCamera } from '../lib/cameraStream'
import { createShooter } from '../lib/capture'
import { problemWith } from '../lib/photoQuality'
import { go } from '../router'
import { Icon } from '../ui'

const MAX_DIGITAL = 6
/** After a tap, the camera goes back to focusing by itself, so a moving snake does not stay blurry. */
const TAP_FOCUS_MS = 8000
const NOTHING = abilities({}, false)
const LABEL = { zoom: 'Zoom', focus: 'Focus', brightness: 'Brightness' }
type Control = keyof typeof LABEL

const read = (t: MediaStreamTrack): Abilities => {
  const known = navigator.mediaDevices.getSupportedConstraints() as { pointsOfInterest?: boolean }
  return abilities((t.getCapabilities?.() ?? {}) as CameraCaps, !!known.pointsOfInterest)
}

export function Camera({ app }: { app: AppState }) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const phoneCamera = useRef<HTMLInputElement>(null)
  const pinch = useRef<{ gap: number; zoom: number } | null>(null)
  const tune = useRef<ReturnType<typeof createTuner> | null>(null)
  const shooter = useRef<ReturnType<typeof createShooter> | null>(null)
  const refocus = useRef<ReturnType<typeof setTimeout>>(undefined)
  const session = useRef(0)
  const [restart, setRestart] = useState(0)
  const [state, setState] = useState<'starting' | 'ready' | 'blocked'>('starting')
  const [can, setCan] = useState<Abilities>(NOTHING)
  const [control, setControl] = useState<Control>('zoom')
  const [zoom, setZoom] = useState(1)
  const [focus, setFocus] = useState<number | null>(null) // null = automatic
  const [brightness, setBrightness] = useState(0)
  const [torch, setTorch] = useState(false)
  const [ring, setRing] = useState<{ x: number; y: number; key: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [doubt, setDoubt] = useState<{ canvas: HTMLCanvasElement; problem: 'dark' | 'blurry' } | null>(null)
  const torchOn = useRef(false)
  torchOn.current = torch

  useEffect(() => {
    let gone = false
    let track: MediaStreamTrack | undefined
    let late: ReturnType<typeof setTimeout> | undefined
    session.current++
    setState('starting')
    setCan(NOTHING)
    setZoom(1)
    setFocus(null)
    setBrightness(0)
    setTorch(false)
    setBusy(false)
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('blocked')
      return
    }
    // The phone's own camera app can take the camera away. Start again once this page is back in view.
    const checkAlive = () => { if (!gone && !document.hidden && track?.readyState === 'ended') setRestart((n) => n + 1) }
    document.addEventListener('visibilitychange', checkAlive)
    openCamera()
      .then(async (s) => {
        if (gone) return
        const t = (track = s.getVideoTracks()[0])
        t.addEventListener('ended', checkAlive)
        video.current!.srcObject = s
        await video.current!.play().catch(() => {})
        if (gone) return
        const send = (tune.current = createTuner(t))
        shooter.current = createShooter(video.current!, t)
        const learn = () => {
          const now = read(t)
          setCan(now)
          return now
        }
        const first = learn()
        // The camera may still have the settings of the last photo.
        send({
          zoom: first.zoom ? Math.max(first.zoom.min, 1) : undefined,
          exposureCompensation: first.brightness ? 0 : undefined,
        }, first.autoFocus ? { focusMode: 'continuous' } : {}).catch(() => {})
        // Some phones report everything they can do only a moment after the start.
        late = setTimeout(learn, 700)
        setState('ready')
      })
      .catch(() => !gone && setState('blocked'))
    return () => {
      gone = true
      session.current++
      clearTimeout(late)
      clearTimeout(refocus.current)
      document.removeEventListener('visibilitychange', checkAlive)
      track?.removeEventListener('ended', checkAlive)
      if (torchOn.current) tune.current?.({ torch: false }).catch(() => {})
      tune.current = null
      shooter.current = null
      void releaseCamera()
    }
  }, [restart])

  useEffect(() => {
    if (!ring) return
    const t = setTimeout(() => setRing(null), 1400)
    return () => clearTimeout(t)
  }, [ring])

  const set: ReturnType<typeof createTuner> = async (keep, justNow) => tune.current?.(keep, justNow)
  const autoFocus = () => {
    clearTimeout(refocus.current)
    setFocus(null)
    set({ focusMode: undefined, focusDistance: undefined }, can.autoFocus ? { focusMode: 'continuous' } : {}).catch(() => {})
  }

  // Real lens zoom where the phone offers it, a digital crop where it does not.
  const lens = can.zoom
  const max = lens ? Math.min(lens.max, 10) : MAX_DIGITAL
  const digital = lens ? 1 : zoom
  const changeZoom = (z: number) => {
    const v = Math.min(max, Math.max(1, z))
    setZoom(v)
    if (lens) set({ zoom: Math.max(lens.min, v) }).catch(() => {})
  }
  const changeFocus = (slider: number) => {
    clearTimeout(refocus.current)
    setFocus(slider)
    set({ focusMode: 'manual', focusDistance: focusDistance(can.focus!, slider) }).catch(() => {})
  }
  const changeBrightness = (v: number) => {
    setBrightness(v)
    set({ exposureCompensation: v }).catch(() => {})
  }
  const tapFocus = (e: React.MouseEvent) => {
    const v = video.current!
    if (!can.tap || state !== 'ready' || busy || !v.videoWidth) return
    const r = box.current!.getBoundingClientRect()
    const tap = { x: e.clientX - r.left, y: e.clientY - r.top }
    const point = focusPoint(tap, { w: r.width, h: r.height }, { w: v.videoWidth, h: v.videoHeight }, digital)
    clearTimeout(refocus.current)
    setRing({ ...tap, key: Date.now() })
    setFocus(null)
    set({ focusMode: undefined, focusDistance: undefined }, { focusMode: can.tap, pointsOfInterest: [point] }).catch(() => {})
    if (can.autoFocus) refocus.current = setTimeout(autoFocus, TAP_FOCUS_MS)
  }

  const shoot = async () => {
    if (!video.current?.videoWidth || !shooter.current || busy) return
    const mine = session.current
    setBusy(true)
    try {
      const { canvas, quality } = await shooter.current(digital)
      if (mine !== session.current) return // the camera was closed in the meantime
      const problem = problemWith(quality)
      if (problem) setDoubt({ canvas, problem })
      else await app.review(canvas, 'camera')
    } catch { /* no picture came through: the button works again */ } finally {
      if (mine === session.current) setBusy(false)
    }
  }

  const gap = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) void app.review(f, 'upload')
  }

  const controls = (['zoom', 'focus', 'brightness'] as const).filter((c) => c === 'zoom' || can[c])
  const shown = controls.includes(control) ? control : 'zoom'
  const hint = busy ? 'Hold still' : state === 'starting' ? 'Starting the camera' : can.tap ? 'Head and body in frame. Tap the screen to focus.' : 'Get the head and body in frame'

  return (
    <div className="camera">
      <div
        ref={box}
        className="viewfinder"
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { gap: gap(e.touches), zoom } }}
        onTouchMove={(e) => { if (e.touches.length === 2 && pinch.current && !busy && !doubt) changeZoom((pinch.current.zoom * gap(e.touches)) / pinch.current.gap) }}
        onTouchEnd={() => { pinch.current = null }}
      >
        <video ref={video} playsInline muted aria-label="Camera view" style={{ transform: `scale(${digital})` }} onClick={tapFocus} />
        {ring && <span key={ring.key} className="focus-ring" aria-hidden="true" style={{ left: ring.x, top: ring.y }} />}
        {doubt && <Still photo={doubt.canvas} />}
        <button type="button" className="round dark close" aria-label="Close camera" onClick={() => go('')}><Icon name="close" /></button>
        {(state !== 'blocked' || doubt) && <button type="button" className="phone-camera" onClick={() => phoneCamera.current?.click()}>Use phone camera</button>}
        {state !== 'blocked' && !doubt && <p className="hint" role="status">{hint}</p>}
        {state === 'blocked' && !doubt && (
          <div className="blocked">
            <h1>The camera is not available here</h1>
            <p>Allow camera access in your browser settings, or use your phone's own camera app.</p>
            <button type="button" className="btn yellow" onClick={() => phoneCamera.current?.click()}><Icon name="camera" />Use phone camera</button>
          </div>
        )}
      </div>
      {doubt ? (
        <div className="controls">
          <div role="alert">
            <h2>{doubt.problem === 'dark' ? 'This photo looks too dark' : 'This photo looks blurry'}</h2>
            <p>{doubt.problem === 'dark'
              ? can.torch && !torch ? 'Turn on the torch and try again. Do not move closer.' : 'Try again with more light. Do not move closer.'
              : 'Hold the phone still and try again. Do not move closer.'}</p>
          </div>
          <div className="pair">
            <button type="button" className="btn yellow" autoFocus onClick={() => setDoubt(null)}>Take again</button>
            <button type="button" className="btn dark-outline" onClick={() => void app.review(doubt.canvas, 'camera')}>Use anyway</button>
          </div>
        </div>
      ) : (
        <div className="controls">
          {state === 'ready' && controls.length > 1 && (
            <div className="control-tabs" role="group" aria-label="Camera settings">
              {controls.map((c) => <button key={c} type="button" aria-pressed={c === shown} onClick={() => setControl(c)}>{LABEL[c]}</button>)}
            </div>
          )}
          {state === 'ready' && (
            <div className="zoom">
              {controls.length === 1 && <span aria-hidden="true">Zoom</span>}
              {shown === 'zoom' && <>
                <input type="range" aria-label="Zoom" min={1} max={max} step={0.1} value={zoom} disabled={busy} onChange={(e) => changeZoom(+e.target.value)} />
                <span className="num">{zoom.toFixed(1)}x</span>
              </>}
              {shown === 'focus' && <>
                <input type="range" aria-label="Focus, from near to far" min={0} max={1} step={0.01} value={focus ?? 0.5} disabled={busy}
                  aria-valuetext={focus === null ? 'Automatic' : `${focusDistance(can.focus!, focus).toFixed(1)} metres`} onChange={(e) => changeFocus(+e.target.value)} />
                {can.autoFocus && <button type="button" className="auto" aria-label="Automatic focus" aria-pressed={focus === null} disabled={busy} onClick={autoFocus}>Auto</button>}
              </>}
              {shown === 'brightness' && <>
                <input type="range" aria-label="Brightness" min={can.brightness!.min} max={can.brightness!.max} step={can.brightness!.step} value={brightness} disabled={busy} onChange={(e) => changeBrightness(+e.target.value)} />
                <span className="num">{brightness > 0 && '+'}{brightness.toFixed(1)}</span>
              </>}
            </div>
          )}
          <div className="shutter-row">
            <button type="button" className="square" aria-label="Upload a photo" onClick={() => file.current?.click()}><Icon name="picture" /></button>
            <button type="button" className="shutter" aria-label="Take photo" disabled={state !== 'ready' || busy} onClick={shoot} />
            {can.torch ? (
              <button type="button" className="square" aria-label="Torch" aria-pressed={torch} disabled={busy} onClick={() => {
                set({ torch: !torch }).then(() => setTorch(!torch)).catch(() => {})
              }}><Icon name="torch" /></button>
            ) : <span />}
          </div>
        </div>
      )}
      <input ref={file} hidden type="file" accept="image/*" onChange={pick} />
      <input ref={phoneCamera} hidden type="file" accept="image/*" capture="environment" onChange={pick} />
    </div>
  )
}

/** The photo that was just taken, shown while the person decides. */
function Still({ photo }: { photo: HTMLCanvasElement }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current!
    const scale = Math.min(1, 1200 / Math.max(photo.width, photo.height))
    c.width = Math.round(photo.width * scale)
    c.height = Math.round(photo.height * scale)
    c.getContext('2d')!.drawImage(photo, 0, 0, c.width, c.height)
  }, [photo])
  return <canvas ref={canvas} className="still" role="img" aria-label="The photo you just took" />
}
