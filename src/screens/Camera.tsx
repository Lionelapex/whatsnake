import { useEffect, useRef, useState } from 'react'
import type { AppState } from '../App'
import { openCamera, releaseCamera } from '../lib/cameraStream'
import { go } from '../router'
import { Icon } from '../ui'

type Caps = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean }
const MAX_DIGITAL = 6

export function Camera({ app }: { app: AppState }) {
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const pinch = useRef<{ gap: number; zoom: number } | null>(null)
  const [state, setState] = useState<'starting' | 'ready' | 'blocked'>('starting')
  const [caps, setCaps] = useState<Caps>({})
  const [zoom, setZoom] = useState(1)
  const [torch, setTorch] = useState(false)
  const torchOn = useRef(false)
  torchOn.current = torch

  useEffect(() => {
    let gone = false
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('blocked')
      return
    }
    openCamera()
      .then(async (s) => {
        if (gone) return
        const t = s.getVideoTracks()[0]
        const can = (t.getCapabilities?.() ?? {}) as Caps
        track.current = t
        setCaps(can)
        // The camera may still have the zoom of the last photo.
        if (can.zoom) t.applyConstraints({ advanced: [{ zoom: Math.max(can.zoom.min, 1) } as MediaTrackConstraintSet] }).catch(() => {})
        video.current!.srcObject = s
        await video.current!.play().catch(() => {})
        if (!gone) setState('ready')
      })
      .catch(() => !gone && setState('blocked'))
    return () => {
      gone = true
      if (torchOn.current) track.current?.applyConstraints({ advanced: [{ torch: false } as MediaTrackConstraintSet] }).catch(() => {})
      void releaseCamera()
    }
  }, [])

  // Real lens zoom where the phone offers it, a digital crop where it does not.
  const lens = caps.zoom && caps.zoom.max > 1 ? caps.zoom : null
  const max = lens ? Math.min(lens.max, 10) : MAX_DIGITAL
  const digital = lens ? 1 : zoom
  const changeZoom = (z: number) => {
    const v = Math.min(max, Math.max(1, z))
    setZoom(v)
    if (lens) track.current?.applyConstraints({ advanced: [{ zoom: Math.max(lens.min, v) } as MediaTrackConstraintSet] }).catch(() => {})
  }

  const shoot = () => {
    const v = video.current!
    if (!v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth / digital)
    c.height = Math.round(v.videoHeight / digital)
    c.getContext('2d')!.drawImage(v, (v.videoWidth - c.width) / 2, (v.videoHeight - c.height) / 2, c.width, c.height, 0, 0, c.width, c.height)
    app.review(c, 'camera')
  }

  const gap = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

  return (
    <div className="camera">
      <div
        className="viewfinder"
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { gap: gap(e.touches), zoom } }}
        onTouchMove={(e) => { if (e.touches.length === 2 && pinch.current) changeZoom((pinch.current.zoom * gap(e.touches)) / pinch.current.gap) }}
        onTouchEnd={() => { pinch.current = null }}
      >
        <video ref={video} playsInline muted aria-label="Camera view" style={{ transform: `scale(${digital})` }} />
        <button type="button" className="round dark close" aria-label="Close camera" onClick={() => go('')}><Icon name="close" /></button>
        {state === 'ready' && <p className="hint">Get the head and body in frame</p>}
        {state === 'starting' && <p className="hint">Starting the camera</p>}
        {state === 'blocked' && (
          <div className="blocked">
            <h1>The camera is not available here</h1>
            <p>Allow camera access in your browser settings, or use your phone's own camera app.</p>
            <button type="button" className="btn yellow" onClick={() => file.current?.click()}><Icon name="camera" />Open camera app</button>
          </div>
        )}
      </div>
      <div className="controls">
        {state === 'ready' && (
          <label className="zoom">Zoom
            <input type="range" min={1} max={max} step={0.1} value={zoom} onChange={(e) => changeZoom(+e.target.value)} />
            <span className="num">{zoom.toFixed(1)}x</span>
          </label>
        )}
        <div className="shutter-row">
          <button type="button" className="square" aria-label="Upload a photo" onClick={() => file.current?.click()}><Icon name="picture" /></button>
          <button type="button" className="shutter" aria-label="Take photo" disabled={state !== 'ready'} onClick={shoot} />
          {caps.torch ? (
            <button type="button" className="square" aria-label="Torch" aria-pressed={torch} onClick={() => {
              track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch)).catch(() => {})
            }}><Icon name="torch" /></button>
          ) : <span />}
        </div>
      </div>
      <input ref={file} hidden type="file" accept="image/*" {...(state === 'blocked' ? { capture: 'environment' as const } : {})} onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) app.review(f, 'upload')
      }} />
    </div>
  )
}
