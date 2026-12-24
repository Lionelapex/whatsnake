import { useEffect, useState } from 'react'
import * as backend from '../lib/backend'
import type { AdminOverview, MostWrong, RecentUsersPage, Result, SignupsDay, TopSpecies } from '../lib/backend'
import { dangerOf, nameOf } from '../lib/data'
import { percent } from '../lib/decide'
import { Scales, TopBar } from '../ui'

const DAYS = 30
const PAGE = 20
const n = (v: number) => v.toLocaleString('en-ZA')
const share = (v: number | null) => (v === null ? 'None yet' : `${Math.round(v * 100)}%`)
const date = (d: string) => new Date(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'Africa/Johannesburg' })

interface All { overview: AdminOverview; days: SignupsDay[]; species: TopSpecies[]; wrong: MostWrong[] }
const need = <T,>(r: Result<T>): T => { if (!r.ok) throw new Error(r.reason); return r.data }

function Stat({ value, label, note }: { value: string; label: string; note: string }) {
  return <div className="stat"><b className="num">{value}</b><strong>{label}</strong><p className="small">{note}</p></div>
}

export default function Admin({ allowed }: { allowed: boolean }) {
  const [data, setData] = useState<All | null>(null)
  const [users, setUsers] = useState<RecentUsersPage | null>(null)
  const [page, setPage] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!allowed) return
    const a = backend.admin
    Promise.all([a.overview(), a.signupsByDay(DAYS), a.topSpecies(), a.mostWrong()])
      .then(([o, d, s, w]) => setData({ overview: need(o), days: need(d), species: need(s), wrong: need(w) }))
      .catch(() => setFailed(true))
  }, [allowed])
  useEffect(() => {
    if (allowed) backend.admin.recentUsers({ limit: PAGE, offset: page * PAGE }).then((r) => (r.ok ? setUsers(r.data) : setFailed(true)))
  }, [allowed, page])

  if (!allowed) return <div className="admin"><TopBar title="Back" /><h1>This page is for admins</h1><p>Sign in with the admin Google account to see it.</p><a className="btn dark" href="#/signin">Sign in</a></div>
  if (failed) return <div className="admin"><TopBar title="Back" /><h1>The numbers did not load</h1><button type="button" className="btn dark" onClick={() => location.reload()}>Try again</button></div>
  if (!data) return <div className="admin"><TopBar title="Back" /><p role="status">Loading</p></div>

  const { overview: o, days, species, wrong } = data
  const top = Math.max(1, ...days.map((d) => d.signups))
  return (
    <main className="admin">
      <div><TopBar title="Back" /><h1>Who is using the app</h1></div>
      <div className="stats">
        <Stat value={n(o.usersTotal)} label="Registered users" note={`${n(o.usersNewToday)} joined today, ${n(o.usersNew7d)} in 7 days`} />
        <Stat value={n(o.usersActive7d)} label="Active this week" note={`${n(o.usersActive30d)} in 30 days`} />
        <Stat value={n(o.scansTotal)} label="Photos checked" note={`${n(o.scansAnonymous)} without an account`} />
        <Stat value={share(o.shareDangerous)} label="Had a danger warning" note={`${n(o.scansDangerous)} checks`} />
        <Stat value={share(o.shareWrong)} label="Marked wrong" note={`of ${n(o.scansWithFeedback)} checks with feedback`} />
      </div>
      <section>
        <h2>New users per day, last {DAYS} days</h2>
        <div className="chart" role="img" aria-label={`New users per day. Highest ${top}, today ${days.at(-1)?.signups ?? 0}.`}>
          {days.map((d) => <div key={d.day} title={`${date(d.day)}: ${d.signups}`} style={{ height: `${(d.signups / top) * 100}%` }} />)}
        </div>
        <div className="between small"><span>{days[0] && date(days[0].day)}</span><span>Most in a day: {Math.max(0, ...days.map((d) => d.signups))}</span><span>Today: {days.at(-1)?.signups ?? 0}</span></div>
      </section>
      <div className="columns">
        <section>
          <h2>Newest users</h2>
          {users && !users.users.length && <p>Nobody has signed up yet.</p>}
          {!!users?.users.length && (
            <table>
              <thead><tr><th>Name</th><th>Joined</th><th>Last seen</th><th>Checks</th></tr></thead>
              <tbody>{users.users.map((u, i) => <tr key={i}><td>{u.displayName ?? 'No name'}</td><td>{date(u.joinedAt)}</td><td>{date(u.lastSeenAt)}</td><td className="num">{n(u.scanCount)}</td></tr>)}</tbody>
            </table>
          )}
          {users && users.total > PAGE && (
            <div className="pair">
              <button type="button" className="btn outline" disabled={!page} onClick={() => setPage(page - 1)}>Newer</button>
              <button type="button" className="btn outline" disabled={(page + 1) * PAGE >= users.total} onClick={() => setPage(page + 1)}>Older</button>
            </div>
          )}
        </section>
        <section>
          <h2>Most seen</h2>
          {!species.length && <p>No photos checked yet.</p>}
          {species.map((s) => (
            <div className="guess" key={s.classId}>
              <span className="guess-line"><strong>{nameOf(s.classId)}</strong><span className="num">{n(s.scans)} ({percent(s.share)})</span></span>
              <Scales p={s.share} danger={dangerOf(s.classId)} />
            </div>
          ))}
        </section>
        <section>
          <h2>Most often marked wrong</h2>
          {!wrong.length && <p>No wrong answers reported yet.</p>}
          {!!wrong.length && (
            <table>
              <thead><tr><th>App said</th><th>People said</th><th>Wrong</th></tr></thead>
              <tbody>{wrong.map((w) => <tr key={w.classId}><td>{nameOf(w.classId)}</td><td>{w.topSuggestedClassId ? nameOf(w.topSuggestedClassId) : 'Not given'}</td><td className="num">{w.wrong} of {w.withFeedback}</td></tr>)}</tbody>
            </table>
          )}
        </section>
      </div>
    </main>
  )
}
