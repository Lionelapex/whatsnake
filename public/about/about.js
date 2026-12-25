// The demo: a photo turns into dots, and the dots become the model's percentages. The numbers are real results.
const DEMOS = [
  { img: 'mamba.webp', name: 'Black mamba', p: [['Black mamba', 0.981, 1], ['Boomslang', 0.007, 1], ['Madagascar cat-eyed snake', 0.004, 0]], text: 'Red warning. Dangerous snakes add up to 99%. A black mamba bite can kill.' },
  { img: 'puff-adder.webp', name: 'Puff adder', p: [['Puff adder', 0.863, 1], ['Moorish viper', 0.023, 1], ['Red adder', 0.016, 1]], text: 'Red warning. Dangerous snakes add up to 96%. A puff adder bite can kill.' },
  { img: 'egg-eater.webp', name: 'Rhombic egg-eater', p: [['Rhombic egg-eater', 0.83, 0], ['Spotted skaapsteker', 0.012, 0], ['Berg adder', 0.011, 1]], text: 'Red warning anyway. The best match is harmless, but dangerous snakes still add up to 7%. The app warns from 5%.' },
]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const $ = (s) => document.querySelector(s)
const canvas = $('.stage canvas'), ctx = canvas.getContext('2d')
const stepEl = $('.step'), list = $('.guesses'), verdict = $('.verdict'), pauseBtn = $('.pause')
const N = 48, ROWS = 8, ROW_H = 46, BAR_Y = 26, GAP = 20, RED = [226, 74, 62], PLAIN = [168, 196, 214]
const T = { photo: 1300, dots: 1500, fly: 2100, hold: 4600 }, TOTAL = T.photo + T.dots + T.fly + T.hold
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp = (v) => Math.min(1, Math.max(0, v))
let W = 0, dpr = 1, at = 0, clock = calm ? TOTAL : 0, last = 0, paused = calm, seen = true, dots = [], dds = [], stage = ''

const images = DEMOS.map((d) => { const i = new Image(); i.src = d.img; return i })
const shown = (v) => (v > 0 && v < 0.01 ? 'under 1%' : `${Math.round(v * 100)}%`)

function build() {
  const d = DEMOS[at], c = document.createElement('canvas')
  c.width = c.height = N
  const x = c.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'
  x.drawImage(images[at], 0, 0, N, N)
  const px = x.getImageData(0, 0, N, N).data
  const rows = [...d.p, ['All the others', 1 - d.p.reduce((s, r) => s + r[1], 0), 0]]
  const total = N * N, cols = total / ROWS, slots = []
  let used = 0
  rows.forEach(([, v], r) => {
    const n = r === rows.length - 1 ? total - used : Math.round(v * total)
    used += n
    for (let i = 0; i < n; i++) slots.push([r, Math.floor(i / ROWS) / cols, i % ROWS])
  })
  // Mixed, so that every part of the photo feeds every bar.
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]] }
  dots = slots.map(([r, u, row], i) => ({ gx: i % N, gy: Math.floor(i / N), c: [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], r, u, row, late: rnd() * 0.35, bad: rows[r][2] }))
  list.replaceChildren(...rows.map(([name]) => {
    const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd')
    dt.textContent = name; row.append(dt, dd); return row
  }))
  dds = [...list.querySelectorAll('dd')].map((el, i) => [el, rows[i][1]])
  document.querySelectorAll('.thumbs button').forEach((b, i) => b.setAttribute('aria-pressed', i === at))
  stage = ''
}

function size() {
  W = canvas.parentElement.clientWidth
  dpr = Math.min(2, devicePixelRatio || 1)
  const h = W + GAP + ROW_H * 4
  canvas.style.height = `${h}px`
  canvas.width = W * dpr; canvas.height = h * dpr
}

function setStage(s) {
  if (s === stage) return
  stage = s
  stepEl.textContent = { photo: 'Your photo', dots: 'Turned into dots', fly: 'Compared with 217 kinds', done: 'The answer' }[s]
  verdict.textContent = s === 'done' ? DEMOS[at].text : 'Reading the photo'
  verdict.classList.toggle('warn', s === 'done')
}

function draw() {
  const img = images[at], cell = W / N, sweep = clamp((clock - T.photo) / T.dots), fly = clamp((clock - T.photo - T.dots) / T.fly)
  const barH = 14, dh = barH / ROWS, dw = W / (N * N / ROWS)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, canvas.height)
  ctx.fillStyle = '#183f32'
  ctx.beginPath(); ctx.roundRect(0, 0, W, W, 14); ctx.fill()
  for (let r = 0; r < 4; r++) ctx.fillRect(0, W + GAP + r * ROW_H + BAR_Y, W, barH)
  const line = sweep * W
  if (sweep < 1) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(0, 0, W, W, 14); ctx.clip()
    ctx.beginPath(); ctx.rect(0, line, W, W); ctx.clip()
    ctx.drawImage(img, 0, 0, W, W); ctx.restore()
  }
  if (sweep > 0) {
    // The finished photo stays faintly behind the answer.
    if (fly > 0) { ctx.save(); ctx.globalAlpha = 0.9 * clamp((fly - 0.45) / 0.55); ctx.beginPath(); ctx.roundRect(0, 0, W, W, 14); ctx.clip(); ctx.drawImage(img, 0, 0, W, W); ctx.restore() }
    for (const d of dots) {
      const sx = d.gx * cell, sy = d.gy * cell
      if (sy > line) continue
      const k = ease(clamp((fly - d.late) / 0.65)), tx = d.u * W, ty = W + GAP + d.r * ROW_H + BAR_Y + d.row * dh
      const w = cell * 0.82 * (1 - k) + (dw + 0.4) * k, h = cell * 0.82 * (1 - k) + (dh + 0.2) * k
      const x = sx + (tx - sx) * k + Math.sin(k * Math.PI) * (d.gx - N / 2) * 0.9, y = sy + (ty - sy) * k
      const t = d.bad ? RED : PLAIN
      ctx.fillStyle = `rgb(${d.c.map((v, i) => Math.round(v + (t[i] - v) * k)).join()})`
      if (k < 0.75) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w / 2, 0, 7); ctx.fill() } else ctx.fillRect(x, y, w, h)
    }
    if (sweep < 1) { ctx.fillStyle = '#f4b619'; ctx.fillRect(0, line - 1.5, W, 3) }
  }
  const count = clamp((fly - 0.3) / 0.7)
  dds.forEach(([el, v]) => { const s = count ? shown(count === 1 ? v : v * count) : ''; if (el.textContent !== s) el.textContent = s })
  setStage(clock < T.photo ? 'photo' : sweep < 1 ? 'dots' : fly < 1 ? 'fly' : 'done')
}

function show(i) { at = i; clock = calm || paused ? TOTAL - 1 : 0; build(); draw() }
function tick(now) {
  const dt = Math.min(50, now - last); last = now
  if (!paused && seen && !document.hidden) {
    clock += dt
    if (clock >= TOTAL) show((at + 1) % DEMOS.length)
    else draw()
  }
  requestAnimationFrame(tick)
}

DEMOS.forEach((d, i) => {
  const b = document.createElement('button'), im = document.createElement('img')
  b.type = 'button'; b.setAttribute('aria-label', d.name); im.src = d.img; im.alt = ''
  b.append(im); b.onclick = () => show(i); $('.thumbs').append(b)
})
pauseBtn.hidden = calm
pauseBtn.onclick = () => { paused = !paused; pauseBtn.textContent = paused ? 'Play' : 'Pause' }
Promise.all(images.map((i) => i.decode())).then(() => {
  size(); show(0)
  new ResizeObserver(() => { if (canvas.parentElement.clientWidth !== W) { size(); draw() } }).observe(canvas.parentElement)
  new IntersectionObserver(([e]) => { seen = e.isIntersecting }).observe(canvas)
  requestAnimationFrame((t) => { last = t; tick(t) })
}).catch(() => { $('.demo').hidden = true })

// The app video plays only while it is on screen.
const video = $('.phone video'), vid = $('.vid')
const label = () => { vid.textContent = video.paused ? 'Play the video' : 'Pause the video' }
let stopped = calm
vid.hidden = false
vid.onclick = () => { stopped = !video.paused; stopped ? video.pause() : video.play() }
video.onplay = video.onpause = label
new IntersectionObserver(([e]) => { if (!e.isIntersecting) video.pause(); else if (!stopped) video.play().catch(() => {}) }, { threshold: 0.35 }).observe(video)

// The scores, drawn as the snake from the app icon: longer means better.
function snakes() {
  const small = innerWidth < 640, w = small ? 360 : 1120, x0 = small ? 0 : 190, full = w - x0 - (small ? 0 : 20), rowH = small ? 92 : 96
  const to = (p) => x0 + (full * p) / 100, s = small ? 22 : 34, top = small ? 64 : 48, goal = to(75), rows = [['Round 1', 62], ['Round 2', 66], ['Round 3, now', 68]]
  const wave = (y, len) => { const step = small ? 30 : 46, a = small ? 5 : 8; let d = `M${x0 + s / 2} ${y}`, x = x0 + s / 2, up = 1; while (x + step < len) { d += ` q${step / 2} ${-a * 2 * up} ${step} 0`; x += step; up = -up } return `${d} L${len} ${y}` }
  $('.rounds').innerHTML = `<svg viewBox="0 0 ${w} ${top + rowH * 3}" aria-hidden="true" font-family="inherit" font-weight="800" fill="#17251f">
    <path d="M${goal} ${top - 14}V${top + rowH * 3 - 24}" stroke="#1f5140" stroke-width="3" stroke-dasharray="3 8" stroke-linecap="round"/>
    <text x="${goal}" y="${top - 26}" text-anchor="middle" font-size="${small ? 17 : 20}" fill="#1f5140">Target 75%</text>
    ${rows.map(([n, p], i) => { const y = top + rowH * i + (small ? 48 : 34), e = to(p) - s / 2, b = wave(y, e), now = i === 2, c = now ? '#f4b619' : '#b9c9bf'
      return `<text x="0" y="${small ? y - 26 : y + 8}" font-size="${small ? 17 : 22}">${n}${small ? `, ${p}%` : ''}</text>
      <g fill="none"><path d="${b}" stroke="${c}" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round"/><path d="${b}" stroke="#17251f" stroke-opacity="${now ? 1 : 0.35}" stroke-width="${s}" stroke-dasharray="${s * 0.34} ${s * 1.1}" stroke-dashoffset="${-s * 0.5}"/><path d="M${e - s * 0.5} ${y}H${e}" stroke="${c}" stroke-width="${s}" stroke-linecap="round"/></g>
      <circle cx="${e + s * 0.1}" cy="${y - s * 0.16}" r="${s * 0.1}"/>${small ? '' : `<text x="${w - 4}" y="${y + 9}" text-anchor="end" font-size="28">${p}%</text>`}` }).join('')}
  </svg>`
}
snakes()
let wasSmall = innerWidth < 640
addEventListener('resize', () => { if (innerWidth < 640 !== wasSmall) { wasSmall = !wasSmall; snakes() } })

const copy = $('.copy')
copy.onclick = () => navigator.clipboard.writeText($('.code code').textContent).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy' }, 2000) }).catch(() => { getSelection().selectAllChildren($('.code code')) })

// The training weights are too large for the repository. Their row appears once they are in a GitHub release.
fetch('https://api.github.com/repos/Lionelapex/whatsnake/releases').then((r) => (r.ok ? r.json() : [])).then((all) => {
  const f = all.flatMap((r) => r.assets).find((a) => a.name.endsWith('.pt'))
  if (!f) return
  const row = $('.weights'), a = row.querySelector('a')
  a.href = f.browser_download_url
  a.textContent = `Download PyTorch, ${Math.round(f.size / 1e6)} MB`
  row.hidden = false
}).catch(() => {})
