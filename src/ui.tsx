import type { ReactNode } from 'react'
import { DANGER_LABEL, dangerOf, isDangerous, isSnake, nameOf } from './lib/data'
import { percent } from './lib/decide'
import type { Danger, Guess } from './lib/types'
import { goBack } from './router'

const PATHS = {
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  picture: <><path d="M4 5h16v14H4z" /><path d="M4 16l5-5 4 4 3-3 4 4" /><path d="M15 9h.01" /></>,
  book: <><path d="M5 4h13v16H7a2 2 0 0 1-2-2z" /><path d="M9 8h5" /></>,
  aid: <path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z" />,
  back: <path d="M15 5l-7 7 7 7" />,
  out: <path d="M9 5H5v14h14v-4M13 4h7v7M20 4l-9 9" />,
  down: <path d="M12 4v15M5 12l7 7 7-7" />,
  tick: <path d="M4 13l5 5L20 7" />,
  warning: <><path d="M12 3L2 20h20z" /><path d="M12 10v4M12 17h.01" /></>,
  question: <><circle cx="12" cy="12" r="9" /><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 16.500h.01" /></>,
  eye: <><path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0z" /><circle cx="12" cy="12" r="3" /></>,
  ruler: <><path d="M2 8h20v8H2z" /><path d="M7 8v4M12 8v4M17 8v4" /></>,
  home: <path d="M4 11l8-7 8 7v9h-6v-6h-4v6H4z" />,
  pin: <><path d="M12 21c-5-6-7-8-7-11a7 7 0 0 1 14 0c0 3-2 5-7 11z" /><circle cx="12" cy="10" r="2.500" /></>,
  moves: <path d="M3 17c4 0 3-10 7-10s2 10 6 10 3-6 5-6" />,
  drop: <path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  torch: <path d="M13 3L6 13h5l-1 8 8-11h-6z" />,
  phone: <path d="M6 3h4l1.5 5-2.500 1.500a11 11 0 0 0 5.500 5.500L16 12.500l5 1.500v4a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 4-7 8-7s8 2 8 7" /></>,
  share: <><path d="M12 15V4M8 7l4-4 4 4" /><path d="M5 12v8h14v-8" /></>,
}

export function Icon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      {PATHS[name]}
    </svg>
  )
}

const SCUTES = 20

/** The share meter, drawn as belly scales. The number is always written beside it. */
export function Scales({ p, danger, tall }: { p: number; danger: Danger | 'plain'; tall?: boolean }) {
  const filled = Math.max(1, Math.round(p * SCUTES))
  return (
    <svg className={`scales ${tall ? 'tall' : ''}`} aria-hidden="true" viewBox={`0 0 ${SCUTES * 12 + 3} 20`} preserveAspectRatio="none">
      {Array.from({ length: SCUTES }, (_, i) => (
        <path key={i} d={`M${i * 12} 1h9q5 9 0 18h-9q5-9 0-18z`} className={i < filled ? `on ${danger}` : ''} style={i < filled ? { animationDelay: `${i * 25}ms` } : undefined} />
      ))}
    </svg>
  )
}

export function GuessRow({ guess }: { guess: Guess }) {
  const danger = dangerOf(guess.id)
  const body = (
    <>
      <span className="guess-line">
        <span>
          <strong>{nameOf(guess.id)}</strong>{' '}
          {isDangerous(danger) && <span className="danger-word">{DANGER_LABEL[danger].toLowerCase()}</span>}
        </span>
        <strong className="num">{percent(guess.p)}</strong>
      </span>
      <Scales p={guess.p} danger={danger} />
    </>
  )
  return isSnake(guess.id) ? (
    <a className="guess" href={`#/snakes/${guess.id}`}>{body}</a>
  ) : (
    <div className="guess">{body}</div>
  )
}

export function TopBar({ title }: { title: string }) {
  return (
    <header className="topbar">
      <button type="button" className="round" aria-label="Back" onClick={goBack}><Icon name="back" /></button>
      <span>{title}</span>
    </header>
  )
}

export function BittenLink() {
  return <a className="btn red" href="#/help"><Icon name="phone" />Someone was bitten</a>
}

export function Nav({ at }: { at: 'identify' | 'map' | 'snakes' | 'help' | '' }) {
  const item = (key: string, href: string, icon: keyof typeof PATHS, label: string) => (
    <a href={href} className={`${key} ${at === key ? 'on' : ''}`} aria-current={at === key ? 'page' : undefined}>
      <Icon name={icon} />{label}
    </a>
  )
  return (
    <nav className="nav" aria-label="Main">
      {item('identify', '#/', 'camera', 'Identify')}
      {item('map', '#/map', 'pin', 'Map')}
      {item('snakes', '#/snakes', 'book', 'Snakes')}
      {item('help', '#/help', 'aid', 'Bite help')}
    </nav>
  )
}

export function Page({ at, children, className = '' }: { at: Parameters<typeof Nav>[0]['at']; children: ReactNode; className?: string }) {
  return (
    <div className={`page ${className}`}>
      <main>{children}</main>
      <Nav at={at} />
    </div>
  )
}
