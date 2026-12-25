// The small movements on these pages. Each one happens once, when you reach it. Nothing loops, and nothing flashes.
// People who asked their phone or computer for less motion see everything in place right away, and so does anyone without JavaScript.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('moves')

addEventListener('DOMContentLoaded', () => {
  const moves = document.documentElement.classList.contains('moves')

  // Score snakes, bars, timelines and the map: the styles in about.css do the moving once they get the class "in".
  if (moves) {
    const io = new IntersectionObserver((all) => all.forEach((e) => {
      if (!e.isIntersecting) return
      e.target.classList.add('in')
      io.unobserve(e.target)
    }), { rootMargin: '0px 0px -18% 0px' })
    document.querySelectorAll('.rounds, .bars li, .journey li, .map').forEach((el) => io.observe(el))
  }

  // The snake from the app icon crawls along the top of the footer and comes to rest there.
  const footer = document.querySelector('footer'), SIZE = 16, H = 46, LONG = 230
  const ground = document.createElement('div')
  ground.className = 'ground'
  ground.setAttribute('aria-hidden', 'true')
  footer.prepend(ground)
  let far = 0, draw = () => {}, done = !moves
  function build() {
    const w = footer.clientWidth, y = H - 15, step = 44, rest = Math.min(w - 40, LONG + w * 0.42)
    let d = `M${-LONG - 60} ${y}`, up = 1
    for (let x = -LONG - 60; x < rest + 120; x += step, up = -up) d += ` q${step / 2} ${-14 * up} ${step} 0`
    ground.innerHTML = `<svg width="${w}" height="${H}" fill="none"><path d="${d}" stroke="#f4b619" stroke-width="${SIZE}" stroke-linecap="round"/><path d="${d}" stroke="#17251f" stroke-width="${SIZE}"/>
      <g><path class="tongue" d="M12 0h8m0 0l5-3m-5 3l5 3" stroke="#e24a3e" stroke-width="1.800" stroke-linecap="round"/><path d="M-2 0H6" stroke="#f4b619" stroke-width="${SIZE + 3}" stroke-linecap="round"/><circle cx="7" cy="-3.500" r="1.900" fill="#17251f"/></g></svg>`
    const [body, bands] = ground.querySelectorAll('path'), head = ground.querySelector('g'), total = body.getTotalLength()
    // How far along the path the head is when it lies at "rest".
    let a = 0, b = total
    while (b - a > 1) { const m = (a + b) / 2; body.getPointAtLength(m).x < rest ? (a = m) : (b = m) }
    const start = LONG, stop = a
    const stripes = Array.from({ length: Math.floor((LONG - 30) / 22) }, () => '6 16').join(' ')
    body.setAttribute('stroke-dasharray', `${LONG} ${total * 2}`)
    bands.setAttribute('stroke-dasharray', `0 14 ${stripes} 0 ${total * 2}`)
    draw = (t) => {
      const at = start + (stop - start) * t, p = body.getPointAtLength(at), q = body.getPointAtLength(at - 6)
      body.setAttribute('stroke-dashoffset', LONG - at)
      bands.setAttribute('stroke-dashoffset', LONG - at)
      head.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI})`)
    }
    far = stop - start
    draw(done ? 1 : 0)
  }
  build()
  let width = innerWidth
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; build() } })
  if (!moves) return
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return
    io.disconnect()
    const time = Math.min(6500, Math.max(3200, far * 6)), from = performance.now()
    requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - from) / time))
      draw(1 - (1 - t) ** 2) // slows down before it stops
      if (t < 1) return requestAnimationFrame(step)
      done = true
      ground.classList.add('rests')
    })
  }, { threshold: 0.3 }).observe(footer)
})
