// Runs the exported model in onnxruntime-web (WASM, one thread) on ml/fixtures and compares with the expected values.
// usage: npm i onnxruntime-web sharp   then   node ml/check_wasm.mjs
import * as ort from 'onnxruntime-web'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
const here = process.env.ML_DIR ?? path.dirname(fileURLToPath(import.meta.url)), pub = process.env.MODEL_DIR ?? path.join(here, '../public/model')
const L = JSON.parse(fs.readFileSync(pub + '/labels.json')), E = JSON.parse(fs.readFileSync(here + '/fixtures/expected.json')), S = L.input.size
ort.env.wasm.numThreads = 1
const s = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(pub + '/model.onnx')), { executionProviders: ['wasm'] })
let worst = 0, same = 0, ms = []
for (const f of E.images) {
  const im = sharp(here + '/fixtures/' + f.file).rotate().png(), b = await im.toBuffer({ resolveWithObject: true }), m = Math.min(b.info.width, b.info.height)
  const rgb = await sharp(b.data).extract({ left: (b.info.width - m) >> 1, top: (b.info.height - m) >> 1, width: m, height: m }).resize(S, S, { kernel: 'linear' }).removeAlpha().raw().toBuffer()
  const x = new Float32Array(3 * S * S); for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) x[c * S * S + i] = (rgb[3 * i + c] / 255 - L.input.mean[c]) / L.input.std[c]
  const t = Date.now(), z = (await s.run({ input: new ort.Tensor('float32', x, [1, 3, S, S]) })).logits.data; ms.push(Date.now() - t)
  const e = Array.from(z, v => Math.exp((v - Math.max(...z)) / L.temperature)), sum = e.reduce((a, v) => a + v), p = e.map(v => v / sum), top = p.indexOf(Math.max(...p))
  const d = Math.max(...f.top5.map(q => Math.abs(q.p - p[L.classes.findIndex(c => c.id === q.id)]))); worst = Math.max(worst, d); same += L.classes[top].id === f.top5[0].id
  console.log(f.file, L.classes[top].id, p[top].toFixed(3), 'expected', f.top5[0].id, f.top5[0].p, 'max diff', d.toFixed(3))
}
console.log(`same top 1: ${same}/${E.images.length}, worst probability difference ${worst.toFixed(3)}, ms per photo ${ms.join(' ')}`); process.exit(same === E.images.length ? 0 : 1)
