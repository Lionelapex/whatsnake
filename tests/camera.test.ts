import { afterEach, describe, expect, it, vi } from 'vitest'
import { abilities, createTuner, focusDistance, focusPoint } from '../src/lib/cameraControls'
import { better, createShooter, cropFor, photoSize, sharpest } from '../src/lib/capture'
import { measureGrey, problemWith } from '../src/lib/photoQuality'

describe('what the phone supports', () => {
  it('offers nothing that the phone does not report', () => {
    expect(abilities({}, true)).toEqual({ zoom: null, torch: false, tap: null, autoFocus: false, focus: null, brightness: null })
  })
  it('needs both a focus mode and a point for tap to focus', () => {
    expect(abilities({ focusMode: ['continuous', 'single-shot'] }, true).tap).toBe('single-shot')
    expect(abilities({ focusMode: ['continuous'] }, true).tap).toBe('continuous')
    expect(abilities({ focusMode: ['manual'] }, true).tap).toBeNull()
    expect(abilities({ focusMode: ['single-shot'] }, false).tap).toBeNull()
  })
  it('shows the focus slider only with manual focus and a real range', () => {
    const focusDistance = { min: 0, max: Infinity }
    expect(abilities({ focusMode: ['manual'], focusDistance }, false).focus).toEqual({ min: 0.01, max: 10 })
    expect(abilities({ focusMode: ['continuous'], focusDistance }, false).focus).toBeNull()
    expect(abilities({ focusMode: ['manual'], focusDistance: { min: 0.12 } }, false).focus).toBeNull()
  })
  it('shows brightness only with a real range', () => {
    expect(abilities({ exposureCompensation: { min: -2, max: 2, step: 0.5 } }, false).brightness).toEqual({ min: -2, max: 2, step: 0.5 })
    expect(abilities({ exposureCompensation: { min: 0, max: 0 } }, false).brightness).toBeNull()
  })
  it('reads the torch as yes or no, and as a list', () => {
    expect(abilities({ torch: true }, false).torch).toBe(true)
    expect(abilities({ torch: [false, true] }, false).torch).toBe(true)
    expect(abilities({ torch: [false] }, false).torch).toBe(false)
  })
  it('covers the whole focus range with the slider', () => {
    expect(focusDistance({ min: 0.1, max: 10 }, 0)).toBeCloseTo(0.1)
    expect(focusDistance({ min: 0.1, max: 10 }, 0.5)).toBeCloseTo(1)
    expect(focusDistance({ min: 0.1, max: 10 }, 1)).toBeCloseTo(10)
  })
})

describe('tap to focus', () => {
  const box = { w: 400, h: 400 }
  const wide = { w: 1600, h: 800 } // fills the box at half size, with 200 cut off left and right
  it('finds the tapped point although the sides are cut off', () => {
    expect(focusPoint({ x: 200, y: 200 }, box, wide, 1)).toEqual({ x: 0.5, y: 0.5 })
    expect(focusPoint({ x: 0, y: 0 }, box, wide, 1)).toEqual({ x: 0.25, y: 0 })
  })
  it('follows digital zoom', () => {
    expect(focusPoint({ x: 0, y: 0 }, box, wide, 2)).toEqual({ x: 0.375, y: 0.25 })
  })
})

describe('camera settings', () => {
  const sent = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map(([c]) => c.advanced[0])
  it('keeps earlier settings, and sends a tap only once', async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined)
    const tune = createTuner({ applyConstraints })
    await tune({ torch: true })
    await tune({}, { focusMode: 'single-shot' })
    await tune({ zoom: 2 })
    expect(sent(applyConstraints)).toEqual([{ torch: true }, { torch: true, focusMode: 'single-shot' }, { torch: true, zoom: 2 }])
  })
  it('joins quick changes while the camera is busy', async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined)
    const tune = createTuner({ applyConstraints })
    await Promise.all([2, 3, 4, 5].map((zoom) => tune({ zoom })))
    expect(sent(applyConstraints)).toEqual([{ zoom: 2 }, { zoom: 5 }])
  })
  it('leaves a camera without settings alone', async () => {
    const applyConstraints = vi.fn()
    await createTuner({ applyConstraints })({ zoom: undefined })
    expect(applyConstraints).not.toHaveBeenCalled()
  })
  it('goes on from the last good settings after a refusal', async () => {
    const applyConstraints = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('no')).mockResolvedValue(undefined)
    const tune = createTuner({ applyConstraints })
    await tune({ zoom: 2 })
    await expect(tune({ torch: true })).rejects.toThrow('no')
    await tune({ exposureCompensation: 1 })
    expect(sent(applyConstraints).at(-1)).toEqual({ zoom: 2, exposureCompensation: 1 })
  })
})

describe('the crop', () => {
  it('keeps the middle of the live picture with digital zoom', () => {
    expect(cropFor({ w: 2560, h: 1440 }, { w: 2560, h: 1440 }, 2)).toEqual({ x: 640, y: 360, w: 1280, h: 720 })
  })
  it('matches the live picture when the full photo has another shape', () => {
    expect(cropFor({ w: 4000, h: 3000 }, { w: 1920, h: 1080 }, 1)).toEqual({ x: 0, y: 375, w: 4000, h: 2250 })
    expect(cropFor({ w: 3000, h: 4000 }, { w: 1080, h: 1920 }, 2)).toEqual({ x: 937.5, y: 1000, w: 1125, h: 2000 })
  })
  it('refuses a photo that is turned another way', () => {
    expect(cropFor({ w: 4000, h: 3000 }, { w: 1080, h: 1920 }, 1)).toBeNull()
  })
  it('asks for the largest photo, within reason', () => {
    expect(photoSize({ imageWidth: { min: 100, max: 4000 }, imageHeight: { min: 100, max: 3000 } })).toEqual({ imageWidth: 4000, imageHeight: 3000 })
    expect(photoSize({ imageWidth: { min: 100, max: 9600 }, imageHeight: { min: 100, max: 7200 } })).toEqual({ imageWidth: 4800, imageHeight: 3600 })
    expect(photoSize({})).toEqual({})
  })
})

const shot = (detail: number, width = 100) => ({ canvas: { width }, quality: { detail, light: 200 } })

describe('choosing the photo', () => {
  it('keeps the sharpest of the quick frames', async () => {
    const frames = [shot(1), shot(3), shot(2)]
    let i = 0
    expect(await sharpest(() => frames[i++], 3, 0)).toBe(frames[1])
  })
  it('prefers the full photo, but not a moved or smaller one', () => {
    const frame = shot(1)
    const good = shot(0.9, 300)
    expect(better(frame, good)).toBe(good)
    expect(better(frame, shot(0.2, 300))).toBe(frame)
    expect(better(frame, shot(1, 50))).toBe(frame)
    expect(better(frame, null)).toBe(frame)
  })
})

describe('taking the photo', () => {
  afterEach(() => vi.unstubAllGlobals())
  const setUp = (photo: { w: number; h: number } | null) => {
    const draws: unknown[][] = []
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: (...a: unknown[]) => draws.push(a),
          getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        }),
      }),
    })
    vi.stubGlobal('Image', class { naturalWidth = photo?.w; naturalHeight = photo?.h; decode = async () => {} })
    const takePhoto = vi.fn(async (_size?: unknown) => { if (!photo) throw new Error('no photo'); return new Blob() })
    vi.stubGlobal('ImageCapture', class {
      takePhoto = takePhoto
      getPhotoCapabilities = async () => ({ imageWidth: { min: 1, max: 4000 }, imageHeight: { min: 1, max: 3000 } })
    })
    const video = { videoWidth: 1600, videoHeight: 900 } as HTMLVideoElement
    return { shoot: createShooter(video, {} as MediaStreamTrack), takePhoto, draws }
  }
  it('uses the full photo, cropped to the zoomed view', async () => {
    const { shoot, takePhoto, draws } = setUp({ w: 4000, h: 3000 })
    const { canvas } = await shoot(2)
    expect(takePhoto).toHaveBeenCalledWith({ imageWidth: 4000, imageHeight: 3000 })
    expect([canvas.width, canvas.height]).toEqual([2000, 1125])
    expect(draws).toContainEqual([expect.anything(), 1000, 937.5, 2000, 1125, 0, 0, 2000, 1125])
  })
  it('falls back to the live picture, and does not try again', async () => {
    const { shoot, takePhoto } = setUp(null)
    expect((await shoot(2)).canvas.width).toBe(800)
    expect((await shoot(1)).canvas.width).toBe(1600)
    expect(takePhoto).toHaveBeenCalledTimes(1)
  })
  it('works on phones without ImageCapture', async () => {
    const { draws } = setUp(null)
    vi.stubGlobal('ImageCapture', undefined)
    const shoot = createShooter({ videoWidth: 1600, videoHeight: 900 } as HTMLVideoElement, {} as MediaStreamTrack)
    expect((await shoot(4)).canvas.width).toBe(400)
    expect(draws.length).toBeGreaterThan(0)
  })
})

describe('photo quality', () => {
  const size = 256
  const picture = (f: (x: number, y: number) => number) => Array.from({ length: size * size }, (_, i) => f(i % size, Math.floor(i / size)))
  const check = (f: (x: number, y: number) => number) => problemWith(measureGrey(picture(f), size, size))
  const stripes = (x: number) => (x % 8 < 4 ? 60 : 200)
  const soft = (x: number) => 130 + 70 * Math.sin(x / 12)
  it('accepts a sharp photo', () => expect(check(stripes)).toBeNull())
  it('warns about a blurry photo', () => expect(check(soft)).toBe('blurry'))
  it('warns about a photo with nothing in it', () => expect(check(() => 150)).toBe('blurry'))
  it('warns about a dark photo', () => expect(check((x) => stripes(x) / 5)).toBe('dark'))
  it('accepts a sharp snake in front of a soft background', () => expect(check((x, y) => (x < 130 && y < 130 ? stripes(x) : soft(x)))).toBeNull())
  it('accepts a snake in torch light at night', () => expect(check((x, y) => (Math.hypot(x - 128, y - 128) < 60 ? stripes(x) : 5))).toBeNull())
})
