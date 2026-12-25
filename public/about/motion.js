// The small movements on these pages. Each one happens once, when you reach it. Nothing loops, and nothing flashes.
// People who asked their phone or computer for less motion see everything in place right away, and so does anyone without JavaScript.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('moves')
document.documentElement.classList.add('js')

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

  // A striped snake that crawls into "host", slows down, and comes to rest. "shape" gives its size and the path it follows.
  function crawl(host, shape) {
    host.setAttribute('aria-hidden', 'true')
    let far = 0, draw = () => {}, done = !moves
    function build() {
      const { w, h, size, long, rest, d, left = 0 } = shape(), k = size / 16
      host.innerHTML = `<svg width="${w}" height="${h}" style="left:${left}px" fill="none"><path d="${d}" stroke="#f4b619" stroke-width="${size}" stroke-linecap="round"/><path d="${d}" stroke="#17251f" stroke-width="${size}"/>
        <g><path class="tongue" d="M12 0h8m0 0l5-3m-5 3l5 3" stroke="#e24a3e" stroke-width="1.800" stroke-linecap="round"/><path d="M-2 0H6" stroke="#f4b619" stroke-width="19" stroke-linecap="round"/><circle cx="7" cy="-3.500" r="1.900" fill="#17251f"/></g></svg>`
      const [body, bands] = host.querySelectorAll('path'), head = host.querySelector('g'), total = body.getTotalLength()
      // How far along the path the head is when it has reached x.
      const reach = (x) => { let a = 0, b = total; while (b - a > 1) { const m = (a + b) / 2; body.getPointAtLength(m).x < x ? (a = m) : (b = m) } return a }
      const start = reach(-size), stop = reach(rest)
      // The stripes are counted back from the neck, so that the first one always sits right behind the head.
      const n = Math.floor((long / k - 28) / 22), tail = long - (22 * n + 6) * k
      const stripes = Array.from({ length: n }, () => `${6 * k} ${16 * k}`).join(' ')
      body.setAttribute('stroke-dasharray', `${long} ${total * 2}`)
      bands.setAttribute('stroke-dasharray', `0 ${tail} ${stripes} 0 ${total * 2}`)
      draw = (t) => {
        const at = start + (stop - start) * t, p = body.getPointAtLength(at), q = body.getPointAtLength(at - 6 * k)
        body.setAttribute('stroke-dashoffset', long - at)
        bands.setAttribute('stroke-dashoffset', long - at)
        head.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI}) scale(${k})`)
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
        host.classList.add('rests')
      })
    }, { threshold: 0.3 }).observe(host)
  }
  const wave = (from, to, y, step, bend) => {
    let d = `M${from} ${y}`, up = 1
    for (let x = from; x < to; x += step, up = -up) d += ` q${step / 2} ${-bend * up} ${step} 0`
    return d
  }

  // The big snake on the front page. Its tail stays outside the page, as in the app.
  const glide = document.querySelector('.glide')
  if (glide) crawl(glide, () => {
    const box = glide.getBoundingClientRect(), h = box.height, w = box.right, size = h * 0.2, step = h * 1.05, rest = w - size * 1.9, long = rest * 1.25 + 200
    return { w, h, left: -box.left, size, long, rest, d: wave(-long - step, w + step, h / 2, step, h * 0.62) }
  })

  // A small one crawls along the top of the footer on every page.
  const footer = document.querySelector('footer'), ground = document.createElement('div')
  ground.className = 'ground'
  footer.prepend(ground)
  crawl(ground, () => {
    const w = footer.clientWidth, long = 230, rest = Math.min(w - 40, long + w * 0.42)
    return { w, h: 46, size: 16, long, rest, d: wave(-long - 60, rest + 120, 31, 44, 14) }
  })

  // Numbers count up to their real value once. The real number is in the page itself, and it keeps its width while it counts.
  if (moves) {
    const io = new IntersectionObserver((all) => all.forEach(({ isIntersecting, target: el }) => {
      if (!isIntersecting) return
      io.unobserve(el)
      const real = el.textContent, goal = Number(real.replace(/\D/g, '')), from = performance.now(), time = goal < 100 ? 900 : 1800
      if (el.matches('dd')) el.style.minWidth = `min(100%, ${el.getBoundingClientRect().width}px)`
      requestAnimationFrame(function step(now) {
        const t = Math.min(1, Math.max(0, (now - from) / time))
        el.textContent = t < 1 ? real.replace(/[\d,]+/, Math.round(goal * (1 - (1 - t) ** 3)).toLocaleString('en-US')) : real
        if (t < 1) requestAnimationFrame(step)
        else el.style.minWidth = ''
      })
    }), { rootMargin: '0px 0px -12% 0px' })
    document.querySelectorAll('.count, .bars b').forEach((el) => io.observe(el))
  }
})
