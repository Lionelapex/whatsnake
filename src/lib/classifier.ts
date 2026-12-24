import type { Thresholds } from './decide'
import { softmax } from './decide'
import type { Guess } from './types'

export interface Labels {
  version: string
  input: { size: number; mean: number[]; std: number[]; layout: string; resize: string }
  temperature: number
  thresholds: Thresholds
  classes: { id: string; scientificName?: string; name?: string }[]
  metrics: Record<string, unknown>
}

/** This copy of the app was published before its recognition model was added. */
export class NoModelError extends Error {}

const base = import.meta.env.BASE_URL
let labelsPromise: Promise<Labels> | null = null
let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, { ok: (logits?: Float32Array) => void; fail: (e: Error) => void }>()
const progressListeners = new Set<(share: number) => void>()

export function getLabels(): Promise<Labels> {
  labelsPromise ??= fetch(`${base}model/labels.json`)
    .then((r) => {
      if (r.status === 404) throw new NoModelError()
      if (!r.ok) throw new Error('Could not load the species list')
      return r.json() as Promise<Labels>
    })
    .catch((e) => {
      labelsPromise = null
      throw e
    })
  return labelsPromise
}

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./classifier.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') return progressListeners.forEach((f) => f(data.value))
    const w = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.type === 'error') w?.fail(new Error(data.message))
    else w?.ok(data.logits)
  }
  worker.onerror = (e) => {
    waiting.forEach((w) => w.fail(new Error(e.message || 'The checker stopped working')))
    waiting.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

function ask(message: Record<string, unknown>, transfer: Transferable[] = []) {
  return new Promise<Float32Array | undefined>((ok, fail) => {
    const id = nextId++
    waiting.set(id, { ok, fail })
    getWorker().postMessage({ ...message, id }, transfer)
  })
}

const modelUrl = (l: Labels) => new URL(`${base}model/model.onnx?v=${l.version}`, location.href).href

export function onModelProgress(f: (share: number) => void): () => void {
  progressListeners.add(f)
  return () => progressListeners.delete(f)
}

/** Fetch the model ahead of time, so the first check is quick and later ones work with no signal. */
export async function warmUp(): Promise<void> {
  await ask({ type: 'load', url: modelUrl(await getLabels()) })
}

/** RGB pixels to the model's normalised NCHW input. */
export function toTensor(rgba: Uint8ClampedArray, size: number, mean: number[], std: number[]): Float32Array {
  const n = size * size
  const out = new Float32Array(3 * n)
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[i * 4 + c] / 255 - mean[c]) / std[c]
  return out
}

/** `image` must already be the square the person framed. */
export async function classify(image: HTMLCanvasElement): Promise<{ guesses: Guess[]; labels: Labels }> {
  const labels = await getLabels()
  const { size, mean, std } = labels.input
  const pixels = resizeSquare(image, size)
  const input = toTensor(pixels.data, size, mean, std)
  const logits = await ask({ type: 'run', url: modelUrl(labels), input, size }, [input.buffer])
  if (!logits || logits.length !== labels.classes.length) throw new Error('The model and species list do not match')
  const p = softmax(logits, labels.temperature)
  return { guesses: labels.classes.map((c, i) => ({ id: c.id, p: p[i] })), labels }
}

/** Halve repeatedly before the last resize: one big jump skips pixels and blurs scale patterns. */
function resizeSquare(src: HTMLCanvasElement, size: number): ImageData {
  let cur = src
  while (cur.width >= size * 2) {
    const half = document.createElement('canvas')
    half.width = half.height = Math.floor(cur.width / 2)
    const g = half.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(cur, 0, 0, half.width, half.height)
    cur = half
  }
  const out = document.createElement('canvas')
  out.width = out.height = size
  const g = out.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(cur, 0, 0, size, size)
  return g.getImageData(0, 0, size, size)
}
