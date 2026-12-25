/** What the camera of this phone can do, and how the camera screen talks to it. */
interface Range { min: number; max: number; step?: number }
export interface CameraCaps {
  zoom?: Range
  torch?: boolean | boolean[]
  focusMode?: string[]
  focusDistance?: Partial<Range>
  exposureCompensation?: Partial<Range>
}
export interface CameraSettings {
  zoom?: number
  torch?: boolean
  focusMode?: string
  focusDistance?: number
  pointsOfInterest?: { x: number; y: number }[]
  exposureCompensation?: number
}
export interface Abilities {
  zoom: Range | null
  torch: boolean
  /** The focus mode to use for a tap, or null when tapping does nothing on this phone. */
  tap: string | null
  autoFocus: boolean
  focus: Range | null
  brightness: Required<Range> | null
}

/** Beyond this distance everything is equally sharp on a phone. */
const FAR = 10

/** Only what the phone reports. Anything it does not report gets no button. */
export function abilities(caps: CameraCaps, canPoint: boolean): Abilities {
  const modes = caps.focusMode ?? []
  const { min: near = 0, max: far = 0 } = caps.focusDistance ?? {}
  const focus = { min: Math.max(0.01, near), max: Math.min(FAR, far) }
  const { min = 0, max = 0, step } = caps.exposureCompensation ?? {}
  return {
    zoom: caps.zoom && caps.zoom.max > 1 ? caps.zoom : null,
    torch: Array.isArray(caps.torch) ? caps.torch.includes(true) : !!caps.torch,
    tap: canPoint ? ['single-shot', 'continuous'].find((m) => modes.includes(m)) ?? null : null,
    autoFocus: modes.includes('continuous'),
    focus: modes.includes('manual') && focus.max > focus.min ? focus : null,
    brightness: max > min ? { min, max, step: step || 0.1 } : null,
  }
}

/** Slider from 0 (near) to 1 (far). Near distances get more room, because focus is most sensitive there. */
export const focusDistance = (r: Range, slider: number) => r.min * (r.max / r.min) ** slider

/**
 * Where a tap lands in the camera picture, from 0 to 1 each way.
 * The picture fills the box, so its edges are cut off, and digital zoom enlarges it from the middle.
 */
export function focusPoint(tap: { x: number; y: number }, box: { w: number; h: number }, picture: { w: number; h: number }, digital: number) {
  const scale = Math.max(box.w / picture.w, box.h / picture.h) * digital
  const at = (t: number, side: number, full: number) => Math.min(1, Math.max(0, (t - side / 2) / (full * scale) + 0.5))
  return { x: at(tap.x, box.w, picture.w), y: at(tap.y, box.h, picture.h) }
}

/**
 * Each change to a camera replaces the one before it, so the settings that must stay are always sent together.
 * Changes made while the camera is busy are joined into one, which keeps the sliders smooth.
 */
export function createTuner(track: Pick<MediaStreamTrack, 'applyConstraints'>) {
  let accepted: CameraSettings = {}
  let next: CameraSettings | null = null
  let once: CameraSettings = {}
  let running: Promise<void> | null = null

  const run = async () => {
    try {
      while (next) {
        const keep: CameraSettings = next
        const all = { ...keep, ...once }
        next = null
        once = {}
        if (Object.keys(all).length) await track.applyConstraints({ advanced: [all as MediaTrackConstraintSet] })
        accepted = keep
      }
    } finally {
      // After a refusal, go on from the last settings that worked.
      next = null
      once = {}
      running = null
    }
  }
  /** `justNow` is sent one time only, so a single focus does not start again with each later change. */
  return (keep: CameraSettings, justNow: CameraSettings = {}): Promise<void> => {
    const merged: CameraSettings = { ...(next ?? accepted), ...keep }
    for (const k of Object.keys(merged) as (keyof CameraSettings)[]) if (merged[k] === undefined) delete merged[k]
    next = merged
    once = { ...once, ...justNow }
    return (running ??= run())
  }
}
