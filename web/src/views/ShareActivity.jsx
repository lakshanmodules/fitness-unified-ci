// The share card for an activity (#19): the editor behind "Share" on an activity, and the sheet
// that draws it. FitShare is the specification for the options; lib/activity-card.js is the card
// itself. The picture is drawn on the device, shown before it goes anywhere, and handed to the
// share sheet as a PNG, the way the workout card already leaves (components/ShareCard.jsx).
import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../lib/i18n.js'
import { Button, Segmented, TextField } from '../components/ui.jsx'
import Icon from '../components/Icon.jsx'
import { useUI } from '../store/useUI.js'
import { useStore } from '../store/useStore.js'
import { makeCanvas, toPng, shareImage, saveImage } from '../lib/share-image.js'
import { MOBILE } from '../lib/mobile.js'
import { readLooks, writeLooks, saveLook, removeLook } from '../lib/card-looks.js'
import {
  LAYOUTS, STATS, COLOURS, DARKEN, EXTRAS, STORIES, activityCardModel, layoutActivityCard, layoutStory, drawActivityCard, statLabel, autoStats,
} from '../lib/activity-card.js'

const PREF = 'og_activity_card'
const LAYOUT_LABEL = () => ({ stack: t('Stack'), row: t('Row'), card: t('Card'), map: t('Map') })
const COLOUR_LABEL = () => ({ white: t('White'), black: t('Black'), sport: t('Sport') })
const DARKEN_LABEL = () => ({ off: t('Off'), light: t('Light'), medium: t('Medium'), strong: t('Strong') })
const DESIGN_LABEL = () => ({ card: t('Card'), night: t('Night'), bib: t('Race bib') })
const EXTRA_LABEL = () => ({
  route: t('Route'), elevation: t('Elevation'), heartRate: t('Heart rate'), splits: t('Splits'),
  zones: t('HR zones'), date: t('Date'), logo: t('Logo'),
})

const readPref = () => {
  try {
    const v = JSON.parse(localStorage.getItem(PREF) || '{}')
    return {
      design: ['card', ...STORIES].includes(v.design) ? v.design : 'card',
      layout: LAYOUTS.includes(v.layout) ? v.layout : 'stack',
      colour: COLOURS.includes(v.colour) ? v.colour : 'sport',
      darken: DARKEN.includes(v.darken) ? v.darken : 'medium',
      stats: Array.isArray(v.stats) ? v.stats.filter(s => STATS.includes(s)) : [],
      extras: Array.isArray(v.extras) ? EXTRAS.filter(e => v.extras.includes(e)) : ['route', 'heartRate', 'splits', 'date', 'logo'],
    }
  } catch (e) { return { design: 'card', layout: 'stack', colour: 'sport', darken: 'medium', stats: [], extras: ['route', 'heartRate', 'splits', 'date', 'logo'] } }
}
const writePref = p => { try { localStorage.setItem(PREF, JSON.stringify(p)) } catch (e) { /* not remembered then */ } }

/**
 * An activity as the card reads it. `a` is an activity from the merged API (Endurain's own shape:
 * `distance_m`, `total_elapsed_time_s`, `average_hr`, `calories`, `track`); anything already in the
 * card's own shape passes through untouched.
 */
// The merged API speaks Endurain's sport names ("running", "cycling"); the card speaks ours.
const SPORT_ALIAS = {
  running: 'run', run: 'run', trail_running: 'run', treadmill_running: 'run', walking: 'hike', hiking: 'hike',
  cycling: 'ride', ride: 'ride', virtual_ride: 'ride', mountain_biking: 'ride', e_bike_ride: 'ride',
  swimming: 'swim', swim: 'swim', open_water_swimming: 'swim', rowing: 'row', row: 'row',
  skiing: 'ski', alpine_skiing: 'ski', nordic_skiing: 'ski', snowboarding: 'ski',
  soccer: 'football', football: 'football', tennis: 'racket', badminton: 'racket', squash: 'racket',
  basketball: 'ball', volleyball: 'ball', climbing: 'climb', bouldering: 'climb',
  boxing: 'fight', martial_arts: 'fight', yoga: 'yoga', pilates: 'yoga', dancing: 'dance', dance: 'dance',
}
export const cardSport = type => SPORT_ALIAS[String(type || '').toLowerCase().replace(/[ -]/g, '_')] || 'other'

export function cardActivity(a = {}) {
  const km = typeof a.km === 'number' ? a.km : typeof a.distance_m === 'number' ? a.distance_m / 1000 : undefined
  const durationS = typeof a.durationS === 'number' ? a.durationS : typeof a.total_elapsed_time_s === 'number' ? a.total_elapsed_time_s : undefined
  const sport = a.sport && SPORT_ALIAS[a.sport] ? a.sport : cardSport(a.activity_type || a.sport)
  const track = Array.isArray(a.route) ? a.route : Array.isArray(a.track) ? a.track : null
  const route = track
    ? track.map(p => (Array.isArray(p) ? p : [p.lat ?? p.latitude, p.lon ?? p.lng ?? p.longitude])).filter(p => p[0] != null && p[1] != null)
    : null
  return {
    sport,
    title: a.title || a.name || undefined,
    d: a.d || (a.start_time ? String(a.start_time).slice(0, 10) : undefined),
    km,
    durationS,
    elevationM: a.elevationM ?? a.elevation_gain_m ?? a.total_elevation_gain_m ?? undefined,
    avgHr: a.avgHr ?? a.average_hr ?? undefined,
    maxHr: a.maxHr ?? a.max_hr ?? undefined,
    calories: a.calories ?? undefined,
    steps: a.steps ?? undefined,
    laps: a.laps ?? undefined,
    swolf: a.swolf ?? undefined,
    strokes: a.strokes ?? undefined,
    strokeType: a.strokeType ?? a.stroke_type ?? undefined,
    route: route && route.length > 1 ? route : null,
    splits: Array.isArray(a.splits) ? a.splits : [],
    zones: Array.isArray(a.zones) ? a.zones : [],
    hrStream: Array.isArray(a.hrStream) ? a.hrStream : Array.isArray(a.hr) ? a.hr : null,
  }
}

/** The sheet, opened from an activity. */
export function shareActivitySheet(activity) {
  useUI.getState().openSheet(close => <ShareActivitySheet activity={activity} close={close} />, { wide: true })
}

export default function ShareActivitySheet({ activity, close }) {
  const S = useStore(s => s.S)
  const toast = useUI(s => s.toast)
  const [pref, setPref] = useState(readPref)
  const [busy, setBusy] = useState(false)
  // Saved looks (#19): a setup kept under a name, applied in one tap. Kept on the device.
  const [looks, setLooks] = useState(() => readLooks(typeof localStorage === 'undefined' ? null : localStorage))
  const [lookName, setLookName] = useState('')
  const canvasRef = useRef(null)
  const set = patch => setPref(p => { const next = { ...p, ...patch }; writePref(next); return next })

  const card = useMemo(() => cardActivity(activity), [activity])
  const unit = S?.unit === 'lb' ? 'mi' : 'km'
  const model = useMemo(() => activityCardModel(card, pref, { unit, speedUnit: unit === 'mi' ? 'mph' : 'km/h' }), [card, pref, unit])
  // Two full story designs of their own (#19), beside the plain card: Night and Race bib.
  const layout = useMemo(
    () => (pref.design === 'card' ? layoutActivityCard(model) : layoutStory(model, { design: pref.design })),
    [model, pref.design],
  )

  // Redraw whenever an option changes. The canvas is the preview and the thing that is exported.
  useEffect(() => {
    const made = makeCanvas(layout.width, layout.height, 'system-ui, sans-serif')
    if (!made) return
    const { ctx } = made
    ctx.fillStyle = '#0c0e12'
    ctx.fillRect(0, 0, layout.width, layout.height)
    drawActivityCard(ctx, layout, { family: 'system-ui, sans-serif' })
    if (canvasRef.current && canvasRef.current !== made.canvas) {
      canvasRef.current.replaceWith(made.canvas)
    }
    canvasRef.current = made.canvas
  }, [layout])

  // The stat chips: tapping adds it to the end, tapping again takes it out. Order is the order
  // they were picked, which is the order the card shows them in.
  // The first tap starts from what Auto already shows, so a card never loses its distance because
  // the person added calories: the list is the card's, seeded once from the sport's own.
  const toggleStat = id => {
    const base = pref.stats.length ? pref.stats : autoStats(card.sport)
    set({ stats: base.includes(id) ? base.filter(s => s !== id) : [...base, id] })
  }
  const toggleExtra = id => set({ extras: pref.extras.includes(id) ? pref.extras.filter(e => e !== id) : [...pref.extras, id] })
  const shown = pref.stats.length ? pref.stats : autoStats(card.sport)
  const keepLook = () => {
    const name = lookName.trim() || t('Look {0}', looks.length + 1)
    setLooks(writeLooks(localStorage, saveLook(looks, name, pref, Date.now())))
    setLookName('')
    toast(t('Kept as {0}', name))
  }
  const dropLook = name => setLooks(writeLooks(localStorage, removeLook(looks, name)))
  // A look is the whole setup, so applying one is the same as having picked every option again.
  const applyLook = look => { setPref(p => ({ ...p, ...look.options })); writePref({ ...pref, ...look.options }) }

  const draw = () => {
    const made = makeCanvas(layout.width, layout.height, 'system-ui, sans-serif')
    if (!made) return null
    made.ctx.fillStyle = '#0c0e12'
    made.ctx.fillRect(0, 0, layout.width, layout.height)
    drawActivityCard(made.ctx, layout, { family: 'system-ui, sans-serif' })
    return made.canvas
  }
  const out = async how => {
    setBusy(true)
    const canvas = draw()
    const blob = canvas ? await toPng(canvas) : null
    setBusy(false)
    if (!blob) { toast(t('Could not create the image')); return }
    const done = await how(blob, 'activity.png', t('My activity'), toast)
    if (done !== false) close?.()
  }

  return <>
    <h3>{t('Share this activity')}</h3>
    <div className="share-card share-story">
      <canvas ref={canvasRef} style={{ width: '100%', borderRadius: 12 }} aria-label={t('Preview of the card')} role="img" />
    </div>

    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Design')}</div>
    <Segmented value={pref.design} onChange={v => set({ design: v })} options={['card', ...STORIES].map(v => ({ value: v, label: DESIGN_LABEL()[v] }))} />

    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Layout')}</div>
    <Segmented value={pref.layout} onChange={v => set({ layout: v })} options={LAYOUTS.map(v => ({ value: v, label: LAYOUT_LABEL()[v] }))} />

    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Colour')}</div>
    <Segmented value={pref.colour} onChange={v => set({ colour: v })} options={COLOURS.map(v => ({ value: v, label: COLOUR_LABEL()[v] }))} />

    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Darken behind the numbers')}</div>
    <Segmented value={pref.darken} onChange={v => set({ darken: v })} options={DARKEN.map(v => ({ value: v, label: DARKEN_LABEL()[v] }))} />

    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('What the card shows')}</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label={t('Stats on the card')}>
      {STATS.map(id => {
        const on = shown.includes(id)
        const order = on ? shown.indexOf(id) + 1 : null
        return <button key={id} type="button" className={'chip nocap' + (on ? ' on' : '')} aria-pressed={on}
          aria-label={on ? t('{0}, number {1} on the card', statLabel(id), order) : statLabel(id)} onClick={() => toggleStat(id)}>
          {statLabel(id)}{on ? ` ${order}` : ''}
        </button>
      })}
    </div>

    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 12 }} role="group" aria-label={t('More on the card')}>
      {EXTRAS.map(id => <button key={id} type="button" className={'chip nocap' + (pref.extras.includes(id) ? ' on' : '')}
        aria-pressed={pref.extras.includes(id)} onClick={() => toggleExtra(id)}>{EXTRA_LABEL()[id]}</button>)}
    </div>

    <div className="small muted" style={{ margin: '12px 0 6px' }}>{t('Looks')}</div>
    {looks.length > 0 && <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }} role="group" aria-label={t('Saved looks')}>
      {looks.map(look => <span key={look.name} className="row" style={{ gap: 4, alignItems: 'center' }}>
        <button type="button" className="chip nocap" onClick={() => applyLook(look)} aria-label={t('Use the look {0}', look.name)}>{look.name}</button>
        <button type="button" className="iconbtn" onClick={() => dropLook(look.name)} aria-label={t('Delete the look {0}', look.name)}><Icon name="xmark" /></button>
      </span>)}
    </div>}
    <div className="row" style={{ gap: 8, alignItems: 'center' }}>
      <TextField value={lookName} onChange={e => setLookName(e.target.value)} placeholder={t('Name this look')} aria-label={t('Name this look')} maxLength={40} />
      <Button size="sm" onClick={keepLook}>{t('Save the look')}</Button>
    </div>

    <div style={{ height: 16 }} />
    <Button variant="primary" icon="share" disabled={busy} onClick={() => out(shareImage)}>{t('Share')}</Button>
    <div style={{ height: 8 }} />
    <Button icon="download" disabled={busy} onClick={() => out(saveImage)}>{MOBILE ? t('Save to Photos') : t('Save the image')}</Button>
  </>
}
