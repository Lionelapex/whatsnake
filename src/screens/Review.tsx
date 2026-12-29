import { useEffect, useRef, useState } from 'react'
import type { AppState } from '../App'
import { NoModelError, onModelProgress } from '../lib/classifier'
import { go } from '../router'
import { Icon, TopBar } from '../ui'

const OUT = 1024
const MAX = 8

/** Frame the animal in a square. Filling the frame is the best thing a person can do for accuracy. */
export function Review({ app }: { app: AppState }) {
  const photo = app.photo
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  // Centre of the view as a share of the picture, plus zoom over "shorter side fills the frame".
  const [view, setView] = useState({ x: 0.5, y: 0.5, z: 1 })
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => { if (!photo) go('') }, [photo])
  useEffect(() => onModelProgress(setProgress), [])

  const draw = (c: HTMLCanvasElement, size: number) => {
    if (!photo) return
    c.width = c.height = size
    const side = Math.min(photo.canvas.width, photo.canvas.height) / view.z
    c.getContext('2d')!.drawImage(photo.canvas, view.x * photo.canvas.width - side / 2, view.y * photo.canvas.height - side / 2, side, side, 0, 0, size, size)
  }
  useEffect(() => { if (canvas.current) draw(canvas.current, 780) })
  if (!photo) return null

  const { width: w, height: h } = photo.canvas
  const clamp = (v: { x: number; y: number; z: number }) => {
    const z = Math.min(MAX, Math.max(1, v.z))
    const half = Math.min(w, h) / z / 2
    const fit = (n: number, len: number) => Math.min(1 - half / len, Math.max(half / len, n))
    return { z, x: fit(v.x, w), y: fit(v.y, h) }
  }
  // Move the photo by a fraction of the visible square, at the current zoom.
  const pan = (dx: number, dy: number) => {
    setView((v) => {
      const side = Math.min(w, h) / v.z
      return clamp({ ...v, x: v.x - dx * side / w, y: v.y - dy * side / h })
    })
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (busy || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const step = 0.05
    switch (e.key) {
      case 'ArrowLeft': pan(-step, 0); break
      case 'ArrowRight': pan(step, 0); break
      case 'ArrowUp': pan(0, -step); break
      case 'ArrowDown': pan(0, step); break
      default: return
    }
    e.preventDefault()
  }
  const move = (e: React.PointerEvent) => {
    const old = pointers.current.get(e.pointerId)
    if (!old || busy) return
    const now = { x: e.clientX, y: e.clientY }
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
    pointers.current.set(e.pointerId, now)
    if (others.length) {
      const o = others[0]
      const ratio = Math.hypot(now.x - o.x, now.y - o.y) / Math.max(1, Math.hypot(old.x - o.x, old.y - o.y))
      setView((v) => clamp({ ...v, z: v.z * ratio }))
    } else {
      const size = box.current!.clientWidth
      pan((now.x - old.x) / size, (now.y - old.y) / size)
    }
  }

  const check = async () => {
    setBusy(true)
    setError('')
    const c = document.createElement('canvas')
    // Do not enlarge past the photo's own pixels.
    draw(c, Math.min(OUT, Math.max(64, Math.round(Math.min(w, h) / view.z))))
    try {
      await app.check(c)
    } catch (e) {
      setBusy(false)
      setProgress(null)
      setError(e instanceof NoModelError
        ? 'The snake checker is still being built, so photos cannot be checked yet. Ask a snake remover, and keep your distance.'
        : navigator.onLine
        ? 'The photo could not be checked. Try again.'
        : 'You have no signal, and the checker has not been saved on this phone yet. Connect once, then it works without signal.')
    }
  }

  return (
    <div className="page plain">
      <TopBar title="Frame the animal" />
      <main className="review">
        <div ref={box} className="frame" role="application" aria-label="Photo position"
          aria-describedby="frame-help" tabIndex={busy ? -1 : 0} aria-disabled={busy}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }}
          onPointerMove={move}
          onPointerUp={(e) => pointers.current.delete(e.pointerId)}
          onPointerCancel={(e) => pointers.current.delete(e.pointerId)}>
          <canvas ref={canvas} role="img" aria-label="Your photo" />
        </div>
        <div className="stack pad">
          <label className="zoom">Zoom
            <input type="range" min={1} max={MAX} step={0.1} value={view.z} disabled={busy} onChange={(e) => setView(clamp({ ...view, z: +e.target.value }))} />
            <span className="num">{view.z.toFixed(1)}x</span>
          </label>
          <p id="frame-help">Drag the photo or use the arrow keys to move it. Zoom in until the snake fills most of the square.</p>
          {error && <p className="notice" role="alert">{error}</p>}
          <button type="button" className="btn yellow big" disabled={busy} onClick={check}>
            {busy ? (progress !== null && progress < 1 ? `Getting the checker ready ${Math.round(progress * 100)}%` : 'Checking') : 'Check this photo'}
          </button>
          <p className="small centre" role="status">{busy && progress !== null ? 'This download happens once. After that it works without signal.' : ''}</p>
          <button type="button" className="btn outline" disabled={busy} onClick={() => go('camera')}><Icon name="camera" />Take another photo</button>
        </div>
      </main>
    </div>
  )
}
