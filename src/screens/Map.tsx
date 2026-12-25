import { useEffect, useMemo, useState } from 'react'
import { askPlace, phonePlace, type Place } from '../lib/place'
import { boxAround, checked, countries, FEW_REPORTS, getRegion, inCountry, outline, regionAt, regions, snakesIn, type Box, type Listed, type Region } from '../lib/regions'
import { go } from '../router'
import { BittenLink, Icon, Page } from '../ui'
import { SpeciesTile } from './SpeciesDetails'

/** The mainland and Madagascar. Small islands far out are in the list under the map. */
const AFRICA: Box = { x: -1850, y: -3800, w: 7050, h: 7350 }
const SHAPES = regions.map((r) => ({ id: r.id, d: outline(r) }))
const date = new Date(`${checked}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const withRoom = (b: Box): Box => {
  const pad = Math.max(b.w, b.h) * 0.08 + 20
  return { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }
}

export default function Map({ id }: { id?: string }) {
  const [place, setPlace] = useState<Place | null>(null)
  const [here, setHere] = useState<string>()
  const [status, setStatus] = useState<'' | 'finding' | 'failed' | 'outside'>('')
  const region = getRegion(id || here || '')

  // Only when the phone already allows it. Otherwise the person taps the button first.
  useEffect(() => {
    let gone = false
    void phonePlace().then((p) => {
      if (gone || !p) return
      setPlace(p)
      setHere(regionAt(p.lat, p.lon)?.id)
    })
    return () => { gone = true }
  }, [])

  const find = async () => {
    setStatus('finding')
    const p = await askPlace()
    const found = p && regionAt(p.lat, p.lon)
    setPlace(p ?? null)
    setStatus(!p ? 'failed' : found ? '' : 'outside')
    if (found) go(`map/${found.id}`)
  }
  const pick = (to: string) => {
    setStatus('')
    go(`map/${to || 'all'}`)
  }

  return (
    <Page at="map">
      <RegionMap region={region} place={place} onPick={pick} />
      <div className="pad stack roomy">
        <div className="stack">
          <h1>{region ? region.name : 'Snakes in your area'}</h1>
          {region && region.name !== region.country && <p className="small">{region.country}</p>}
          {!region && <p>Tap the map to see which snakes people have reported there.</p>}
          <button type="button" className={`btn ${region ? 'outline' : 'yellow'}`} disabled={status === 'finding'} onClick={find}>
            <Icon name="pin" />{status === 'finding' ? 'Finding your region' : 'Use my location'}
          </button>
          <p className="small" role="status">
            {status === 'failed' ? 'Your location could not be read. Allow it in your browser settings, or choose a region below.'
              : status === 'outside' ? 'You seem to be outside the area of this map. Choose a region below.'
              : 'This page finds your region on your phone. It does not send your location to anyone.'}
          </p>
          <label className="field">Or choose a region
            <select value={region?.id ?? ''} onChange={(e) => pick(e.target.value)}>
              <option value="">All of Africa</option>
              {countries.map((c) => {
                const parts = inCountry(c)
                const options = parts.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)
                return parts.length > 1 ? <optgroup key={c} label={c}>{options}</optgroup> : options
              })}
            </select>
          </label>
        </div>
        {region && <Snakes region={region} />}
        <p className="small">Reports: <a href="https://www.gbif.org/" target="_blank" rel="noreferrer">GBIF.org</a>, {date}. Most come from iNaturalist and museums. Map outlines: Natural Earth.</p>
      </div>
    </Page>
  )
}

function RegionMap({ region, place, onPick }: { region?: Region; place: Place | null; onPick(id: string): void }) {
  const view = useMemo(() => (region ? withRoom(boxAround(inCountry(region.country))) : AFRICA), [region])
  const dot = Math.max(view.w, view.h) / 60
  return (
    <div className="region-map">
      {/* The list under the map offers the same choice by name, for keyboards and screen readers. */}
      <svg aria-hidden="true" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}>
        {SHAPES.map((s) => <path key={s.id} d={s.d} data-region={s.id} onClick={() => onPick(s.id)} />)}
        {region && <path d={outline(region)} className="on" />}
        {place && <circle cx={place.lon * 100} cy={-place.lat * 100} r={dot} />}
      </svg>
      {region && <button type="button" className="region-map-all" onClick={() => onPick('')}>All of Africa</button>}
    </div>
  )
}

const reportsOf = (n: number) => (n === 0 ? 'Known from books' : `${n.toLocaleString('en-GB')} ${n === 1 ? 'report' : 'reports'}`)
const Tiles = ({ list }: { list: Listed[] }) => (
  <div className="grid">{list.map((l) => <SpeciesTile key={l.species.id} s={l.species} note={reportsOf(l.reports)} />)}</div>
)

function Snakes({ region }: { region: Region }) {
  const { dangerous, others, elsewhere, elsewhereDangerous, reports } = useMemo(() => snakesIn(region), [region])
  return (
    <>
      <div className="notice stack">
        <p><strong>A snake that is not listed can still be here.</strong> This list only shows what people have reported. A single report can be a mistake.</p>
        {reports < FEW_REPORTS && <p>There are few reports from this region, so many snakes are missing.</p>}
        <p>Keep at least 5 metres away from every snake.</p>
      </div>
      <BittenLink />
      {dangerous.length > 0 && <section className="stack"><h2>Dangerous snakes ({dangerous.length})</h2><Tiles list={dangerous} /></section>}
      {others.length > 0 && <section className="stack"><h2>Other snakes ({others.length})</h2><Tiles list={others} /></section>}
      {elsewhere.length > 0 && (
        <details key={region.id}>
          <summary>{elsewhere.length} more reported elsewhere in {region.country}{elsewhereDangerous > 0 && `, ${elsewhereDangerous} of them dangerous`}</summary>
          <Tiles list={elsewhere} />
        </details>
      )}
    </>
  )
}
