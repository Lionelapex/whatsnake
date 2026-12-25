/** Takes the photo: the best of a few quick frames, or a full-quality photo where the phone can make one. */
import { measure, type Quality } from './photoQuality'

interface PhotoSize { imageWidth?: number; imageHeight?: number }
interface SizeRange { min: number; max: number }
interface PhotoCamera {
  takePhoto(settings?: PhotoSize): Promise<Blob>
  getPhotoCapabilities(): Promise<{ imageWidth?: SizeRange; imageHeight?: SizeRange }>
}
export interface Shot { canvas: HTMLCanvasElement; quality: Quality }

const FRAMES = 4
const FRAME_GAP_MS = 70
const PHOTO_WAIT_MS = 4000
/** Larger photos only cost memory on a phone. */
const MAX_PHOTO_SIDE = 4800
const MAX_CANVAS_SIDE = 3200

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

const inTime = <T>(p: Promise<T>, ms: number) => {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([p, new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error('Too slow')), ms) })])
    .finally(() => clearTimeout(timer))
}

/**
 * The part of a photo that matches the camera picture, after digital zoom.
 * A photo often has another shape than the live picture and shows more at two of its sides. Null when it is turned another way.
 */
export function cropFor(photo: { w: number; h: number }, live: { w: number; h: number }, digital: number) {
  if ((photo.w - photo.h) * (live.w - live.h) < 0) return null
  const shape = live.w / live.h
  const full = Math.min(photo.w, photo.h * shape)
  const w = Math.round(full / digital)
  const h = Math.round(full / shape / digital)
  return { x: (photo.w - w) / 2, y: (photo.h - h) / 2, w, h }
}

/** The largest photo the camera offers, scaled down when it is huge. */
export function photoSize(can: { imageWidth?: SizeRange; imageHeight?: SizeRange }): PhotoSize {
  const { imageWidth: w, imageHeight: h } = can
  if (!w?.max || !h?.max) return {}
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(w.max, h.max))
  return { imageWidth: Math.max(w.min, Math.round(w.max * scale)), imageHeight: Math.max(h.min, Math.round(h.max * scale)) }
}

/** The full photo wins, unless the phone moved while it was taken or it holds fewer pixels. */
export function better<T extends { canvas: { width: number }; quality: Quality }>(frame: T, photo: T | null): T {
  return photo && photo.canvas.width >= frame.canvas.width && photo.quality.detail >= frame.quality.detail * 0.6 ? photo : frame
}

function draw(source: CanvasImageSource, size: { w: number; h: number }, live: { w: number; h: number }, digital: number): Shot | null {
  const crop = cropFor(size, live, digital)
  if (!crop) return null
  const scale = Math.min(1, MAX_CANVAS_SIDE / Math.max(crop.w, crop.h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(crop.w * scale)
  canvas.height = Math.round(crop.h * scale)
  const g = canvas.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height)
  return { canvas, quality: measure(canvas) }
}

/** Looks at a few frames, a moment apart, and keeps the sharpest. */
export async function sharpest<T extends { quality: Quality }>(grab: () => T, frames = FRAMES, gap = FRAME_GAP_MS): Promise<T> {
  let best = grab()
  for (let i = 1; i < frames; i++) {
    await wait(gap)
    const next = grab()
    if (next.quality.detail > best.quality.detail) best = next
  }
  return best
}

export function createShooter(video: HTMLVideoElement, track: MediaStreamTrack) {
  const Maker = (globalThis as { ImageCapture?: new (t: MediaStreamTrack) => PhotoCamera }).ImageCapture
  let camera: PhotoCamera | null = null
  try {
    if (Maker) camera = new Maker(track)
  } catch { /* the live picture is used instead */ }
  const size = camera ? Promise.resolve(camera).then((c) => c.getPhotoCapabilities()).then(photoSize).catch(() => ({})) : null

  const fullPhoto = async (live: { w: number; h: number }, digital: number): Promise<Shot | null> => {
    if (!camera) return null
    let url = ''
    try {
      const blob = await inTime(Promise.resolve(size).then((s) => camera!.takePhoto(s ?? {})), PHOTO_WAIT_MS)
      url = URL.createObjectURL(blob)
      const img = new Image()
      img.src = url
      await img.decode() // the browser applies the photo's rotation tag
      return draw(img, { w: img.naturalWidth, h: img.naturalHeight }, live, digital)
    } catch {
      camera = null // do not make the person wait for it again
      return null
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }

  return async (digital: number): Promise<Shot> => {
    const live = { w: video.videoWidth, h: video.videoHeight }
    const frame = await sharpest(() => draw(video, live, live, digital)!)
    return better(frame, await fullPhoto(live, digital))
  }
}
