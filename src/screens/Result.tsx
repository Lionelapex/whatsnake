import { useEffect, useRef, useState } from 'react'
import type { AppState } from '../App'
import { APP_NAME, STILL_LEARNING } from '../config'
import * as backend from '../lib/backend'
import { getLabels, type Labels } from '../lib/classifier'
import { dangerOf, getGroup, getSpecies, isDangerous, isSnake, nameOf, photoOf } from '../lib/data'
import { decide, percent, STRANGER } from '../lib/decide'
import { listChecks, updateCheck } from '../lib/history'
import type { Species } from '../lib/types'
import { Credit, SpeciesDetails, SpeciesHead } from './SpeciesDetails'
import { BittenLink, GuessRow, Icon, Page, Scales, TopBar } from '../ui'

const PROPER = /^(\S+'s|Africa|Albany|Algerian|Angola|Atlas|Cape|Calabar|Central African|Congo|Dahomey|East African|Egyptian|Ethiopian|Gaboon|Great Lakes|Kenya|Madagascar|Mahafaly|Malagasy|Mali|Mograbin|Moila|Montpellier|Moorish|Mount|Mozambique|Namaqua|Natal|North-east African|Nubian|Nyanga|Rungwe|Sahara|Schokari|Southern African|Sudan|Usambara|West African)/
/** "Black mamba" to "a black mamba", "Oates's vine snake" to "an Oates's vine snake". */
const withArticle = (name: string) =>
  `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${PROPER.test(name) ? name : name[0].toLowerCase() + name.slice(1)}`

export function Result({ app, id }: { app: AppState; id: string }) {
  const [check] = useState(() => listChecks().find((c) => c.id === id))
  const [labels, setLabels] = useState<Labels | null>(null)
  const [feedback, setFeedback] = useState(check?.feedback)
  const [shared, setShared] = useState('')
  const [rateFailed, setRateFailed] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const details = useRef<HTMLElement>(null)
  useEffect(() => { getLabels().then(setLabels).catch(() => {}) }, [])

  if (!check) return <Page at="identify"><TopBar title="Result" /><div className="pad stack"><h1>This check is no longer on this phone</h1><a className="btn yellow" href="#/">Check a photo</a></div></Page>
  if (!labels) return <Page at="identify"><TopBar title="Result" /></Page>

  const v = decide(check.guesses, labels.thresholds, dangerOf)
  const top = v.top
  const danger = top ? dangerOf(top.id) : 'unknown'
  const sp = top && getSpecies(top.id)
  const picture = app.lastPhoto?.id === id ? app.lastPhoto.url : check.thumb
  const warn = v.warnAbout
  const warnIsTop = warn && top && warn.id === top.id
  const warnDeadly = warn && dangerOf(warn.id) === 'deadly'

  // One tile per likely snake; the dangerous one opens first when there is a warning.
  const options = v.rows.map((r) => getSpecies(r.id)).filter((o): o is Species => !!o)
  const shown = options.find((o) => o.id === picked) ?? options.find((o) => o.id === warn?.id) ?? options[0]
  const shownPhoto = shown && photoOf(shown.id)

  const rate = async (f: 'right' | 'wrong') => {
    // Read again: the server id arrives after this screen opens.
    const scanId = listChecks().find((c) => c.id === id)?.scanId
    const sent = !scanId || (await backend.setFeedback(scanId, f)).ok
    setRateFailed(!sent)
    if (!sent) return
    setFeedback(f)
    updateCheck(id, { feedback: f })
  }
  const share = async () => {
    const lines = v.rows.map((r) => `${nameOf(r.id)}: ${percent(r.p)}`).join('\n')
    const text = `What snake is this? ${APP_NAME} thinks:\n${lines}\nThis is a guess from a photo. Can an expert confirm?`
    try {
      const blob = await (await fetch(picture)).blob()
      const f = new File([blob], 'snake.jpg', { type: 'image/jpeg' })
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ text, files: [f] })
      else if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setShared('Copied. Paste it with your photo.')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setShared('Sharing did not work on this phone.')
    }
  }

  return (
    <Page at="identify">
      <TopBar title="Result" />
      <img className="result-photo" src={picture} alt="The photo you checked" />

      {warn && (
        <section className="alarm" role="alert">
          <h1>
            {warnIsTop && v.certainty === 'confident' ? 'This is very likely' : 'This could be'} {withArticle(nameOf(warn.id))}
          </h1>
          <p>{!getSpecies(warn.id)?.venomType ? 'It has no venom, but a big one can badly hurt a person or a pet.' : warnDeadly ? 'Its bite can kill.' : 'A bite needs a hospital.'} Move everyone and all pets away now. Watch it from far off, and do not try to catch or kill it.</p>
        </section>
      )}

      <div className="pad stack roomy">
        {!top && <div className="stack"><h1>No animal found</h1><p>Zoom in on the animal and check again. If you saw a snake, keep your distance.</p></div>}

        {top && !warn && v.certainty === 'unsure' && (
          <div className="stack">{top.id === STRANGER
            ? <><h1>A snake we cannot name</h1><p>{getGroup(STRANGER)?.note}</p></>
            : <><h1>Not sure about this one</h1><p>Treat it as dangerous. The photo may be too dark, too far or blurry.</p></>}</div>
        )}

        {top && !warn && v.certainty !== 'unsure' && (
          <div className="stack">
            <div>
              <p className="lead">{v.certainty === 'confident' ? 'Very likely' : 'Probably'}</p>
              <h1>{nameOf(top.id)}</h1>
              {sp && <p className="latin">{sp.scientificName}</p>}
            </div>
            <div className="meter"><Scales p={top.p} danger="plain" tall /><span className="num">{percent(top.p)}</span></div>
            <p className={isDangerous(danger) ? 'calm warn' : 'calm'}>
              {isSnake(top.id)
                ? <><strong>{danger === 'harmless' ? 'Not known to be harmful to people.' : danger === 'mild' ? 'Its venom is mild for most people.' : 'Its venom is not well studied.'}</strong> Photos can mislead, so leave it alone and keep pets inside.</>
                : <>{getGroup(top.id)?.description} {getGroup(top.id)?.note}</>}
            </p>
          </div>
        )}

        {STILL_LEARNING && <p className="notice"><strong>Test version.</strong> {APP_NAME} is still learning and can be wrong, even about dangerous snakes.</p>}

        {(!top || v.certainty === 'unsure') && <a className="btn yellow" href="#/camera"><Icon name="camera" />Try another photo</a>}

        {top && (
          <section>
            <h2>{v.certainty === 'unsure' ? 'Closest matches' : warn ? 'What it most looks like' : 'It could also be'}</h2>
            {v.rows.filter((r) => warn || v.certainty === 'unsure' || r.id !== top.id).map((r) => <GuessRow key={r.id} guess={r} />)}
          </section>
        )}

        {shown && <button type="button" className="btn outline" onClick={() => details.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}><Icon name="down" />Compare and read more</button>}
        {(warn || (top && isSnake(top.id))) && <a className="btn dark" href="#/help/remover"><Icon name="phone" />Find a snake remover</a>}
        <BittenLink />

        {shown && (
          <section className="stack details" ref={details}>
            <h2>Compare with your photo</h2>
            {options.length > 1 && (
              <div className="picker" role="group" aria-label="Choose a snake to compare">
                {options.map((o) => (
                  <button type="button" key={o.id} aria-pressed={o.id === shown.id} onClick={() => setPicked(o.id)}>
                    {photoOf(o.id) ? <img src={photoOf(o.id)!.src} alt="" /> : <span className="nophoto">No photo yet</span>}
                    <span>{o.commonName}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="pair compare">
              <figure><img src={picture} alt="Your photo" /><figcaption>Your photo</figcaption></figure>
              <figure>{shownPhoto ? <img src={shownPhoto.src} alt={shown.commonName} /> : <span className="nophoto">No photo yet</span>}<figcaption>{shown.commonName}</figcaption></figure>
            </div>
            <Credit id={shown.id} />
            <SpeciesHead s={shown} guess />
            <SpeciesDetails s={shown} />
          </section>
        )}

        <section className="stack">
          <h2>Get a second opinion</h2>
          <p>This is a computer's guess from one photo. Ask a snake group or a remover to confirm it.</p>
          <button type="button" className="btn outline" onClick={share}><Icon name="share" />Share photo and result</button>
          {shared && <p role="status">{shared}</p>}
        </section>

        {top && (
          <section className="stack">
            <h2>Do you know if this is right?</h2>
            {feedback ? <p role="status">Saved, thank you.</p> : (
              <div className="pair">
                <button type="button" className="btn outline" onClick={() => rate('right')}>It is right</button>
                <button type="button" className="btn outline" onClick={() => rate('wrong')}>It is wrong</button>
              </div>
            )}
            {rateFailed && <p role="status">Not saved. Check your signal and try again.</p>}
          </section>
        )}
      </div>
    </Page>
  )
}
