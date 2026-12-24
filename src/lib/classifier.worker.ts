/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

// One thread: more needs cross-origin isolation headers, which free static hosts do not set.
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href }

let session: Promise<ort.InferenceSession> | null = null

async function download(url: string): Promise<Uint8Array> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Model download failed (${res.status})`)
  const total = Number(res.headers.get('content-length')) || 0
  const parts: Uint8Array[] = []
  let got = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    if (total) self.postMessage({ type: 'progress', value: Math.min(1, got / total) })
  }
  const all = new Uint8Array(got)
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}

function load(url: string) {
  session ??= download(url)
    .then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }))
    .catch((e) => {
      session = null // let the next attempt try again
      throw e
    })
  return session
}

self.onmessage = async (e: MessageEvent) => {
  const { type, id, url, input, size } = e.data
  try {
    const s = await load(url)
    if (type === 'load') return self.postMessage({ type: 'done', id })
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, size, size]) })
    self.postMessage({ type: 'done', id, logits: out[s.outputNames[0]].data })
  } catch (err) {
    self.postMessage({ type: 'error', id, message: String((err as Error)?.message ?? err) })
  }
}
