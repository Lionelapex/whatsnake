/** Tells a blurry or dark photo from a good one. Everything runs on the phone. */
export interface Quality {
  /** How much fine detail the sharpest parts hold, whatever their contrast. Higher is sharper. */
  detail: number
  /** The light level, 0 to 255, that only the brightest tenth of the photo goes above. */
  light: number
}

const SIDE = 512
const TILE = 64
/** Plain areas such as sky or bare sand say nothing about sharpness. */
const MIN_CONTRAST = 60
/** Set with the reference photos in this app: the softest scores 0.25, and most drop below 0.03 with a clearly visible blur. */
export const MIN_DETAIL = 0.03
export const MIN_LIGHT = 60

/** `grey` holds one brightness, 0 to 255, for each pixel. */
export function measureGrey(grey: Float32Array | number[], w: number, h: number): Quality {
  const details: number[] = []
  // Tile by tile, because a sharp snake in front of a soft background is a good photo.
  for (let ty = 1; ty < h - 1; ty += TILE)
    for (let tx = 1; tx < w - 1; tx += TILE) {
      let n = 0, sum = 0, squares = 0, edges = 0
      for (let y = ty; y < Math.min(ty + TILE, h - 1); y++)
        for (let x = tx; x < Math.min(tx + TILE, w - 1); x++) {
          const i = y * w + x
          const v = grey[i]
          const edge = 4 * v - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w]
          n++
          sum += v
          squares += v * v
          edges += edge * edge
        }
      const contrast = squares / n - (sum / n) ** 2
      if (n >= (TILE * TILE) / 4 && contrast >= MIN_CONTRAST) details.push(edges / n / contrast)
    }
  details.sort((a, b) => b - a)
  const top = details.slice(0, Math.ceil(details.length / 4))
  const light = Float32Array.from(grey).sort()[Math.floor(grey.length * 0.9)]
  return { detail: top.length ? top.reduce((s, d) => s + d, 0) / top.length : 0, light }
}

export function problemWith(q: Quality): 'dark' | 'blurry' | null {
  if (q.light < MIN_LIGHT) return 'dark'
  return q.detail < MIN_DETAIL ? 'blurry' : null
}

/** Halve repeatedly first: one big jump skips pixels, which hides blur. */
export function measure(photo: HTMLCanvasElement): Quality {
  let cur = photo
  for (;;) {
    const scale = Math.max(0.5, Math.min(1, SIDE / Math.max(cur.width, cur.height)))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(cur.width * scale))
    c.height = Math.max(1, Math.round(cur.height * scale))
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(cur, 0, 0, c.width, c.height)
    cur = c
    if (Math.max(c.width, c.height) <= SIDE) break
  }
  const { data } = cur.getContext('2d')!.getImageData(0, 0, cur.width, cur.height)
  const grey = new Float32Array(cur.width * cur.height)
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  return measureGrey(grey, cur.width, cur.height)
}
