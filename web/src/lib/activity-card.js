// The share card for an activity: a run, a ride, a swim, anything that is not a gym workout (#19).
//
// FitShare (BrickyStudios/FitShare, GPL-3.0) is the specification, not the source: its option set
// is what this module implements, in our own code and with our own drawing. Its editor is a
// Compose app and does not port; its web renderer is the drawing reference.
//
//   Layout  stack (stats above the route, Strava-like) · row (stats in one line) · card (a
//           translucent panel) · map (a big route, one line of stats)
//   Stats   any of the ones below, in the order they were picked; "auto" picks by sport
//   Colour  white · black · the sport's own colour, with a darken step behind the numbers so
//           they stay readable over a bright photo
//   Extras  route · elevation profile · heart-rate graph · km splits with the fastest marked ·
//           heart-rate zones · date · logo
//
// Everything here is pure: `activityCardModel` turns an activity and a set of options into what
// the card says, `layoutActivityCard` turns that into a list of drawing operations, and
// `drawActivityCard` paints those operations. No DOM, no canvas, no fetch, so it is testable and
// the phone shell and the browser draw the same card.
import { SPORT_LABEL } from './activities.js'

/** The four layouts, in FitShare's order. */
export const LAYOUTS = ['stack', 'row', 'card', 'map']
/** Every stat a card can carry. The ids are ours; the labels are the card's. */
export const STATS = [
  'distance', 'time', 'pace', 'speed', 'elevation', 'hrAvg', 'hrMax',
  'calories', 'steps', 'laps', 'swolf', 'strokes', 'strokeType',
]
/** The colour choices. `sport` is the sport's own colour, the way FitShare gives each one. */
export const COLOURS = ['white', 'black', 'sport']
/** How much scrim sits behind the numbers, for a card over a photo. */
export const DARKEN = ['off', 'light', 'medium', 'strong']
export const EXTRAS = ['route', 'elevation', 'heartRate', 'splits', 'zones', 'date', 'logo']
/** The two story designs, which are cards of their own at 1080x1920. */
export const STORIES = ['night', 'bib']

// One colour per sport, the way FitShare gives each sport its own. Ours are the app's palette
// rather than FitShare's, so a card matches the rest of the app.
export const SPORT_COLOUR = {
  run: '#f97316', ride: '#38bdf8', swim: '#22d3ee', hike: '#84cc16', row: '#a78bfa', ski: '#e2e8f0',
  football: '#4ade80', racket: '#facc15', ball: '#fb923c', climb: '#f472b6', fight: '#ef4444',
  yoga: '#c084fc', dance: '#f0abfc', other: '#a3e635',
}

// Auto picks the stats that sport is actually measured by, the way FitShare's Auto does.
const AUTO = {
  run: ['distance', 'time', 'pace', 'elevation', 'hrAvg'],
  hike: ['distance', 'time', 'elevation', 'hrAvg'],
  ride: ['distance', 'time', 'speed', 'elevation', 'hrAvg'],
  ski: ['distance', 'time', 'speed', 'elevation'],
  swim: ['distance', 'time', 'swolf', 'strokes', 'strokeType'],
  row: ['distance', 'time', 'pace', 'strokeType'],
  football: ['time', 'distance', 'calories', 'hrAvg'],
  racket: ['time', 'calories', 'hrAvg'],
  ball: ['time', 'distance', 'calories'],
  climb: ['time', 'laps', 'hrAvg'],
  fight: ['time', 'calories', 'hrAvg'],
  yoga: ['time', 'calories'],
  dance: ['time', 'calories'],
  other: ['time', 'distance', 'calories'],
}

/** What "auto" shows for a sport, as a fresh list, so a caller can reorder it. */
export const autoStats = sport => [...(AUTO[sport] || AUTO.other)]

/** The darken step as the alpha of the scrim behind the numbers. */
export const darkenAlpha = step => ({ off: 0, light: 0.18, medium: 0.34, strong: 0.52 }[step] ?? 0)

/** Only the values the card can actually show: a stat with no number is not on the card. */
export function statValue(id, a, { unit = 'km', speedUnit } = {}) {
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null)
  switch (id) {
    case 'distance': {
      const km = num(a.km) ?? (num(a.distanceM) != null ? a.distanceM / 1000 : null)
      if (km == null || km <= 0) return null
      return unit === 'mi' ? { value: (km * 0.621371).toFixed(2), unit: 'mi' } : { value: km.toFixed(2), unit: 'km' }
    }
    case 'time': {
      const s = num(a.durationS) ?? (num(a.min) != null ? a.min * 60 : null)
      return s == null || s <= 0 ? null : { value: clock(s), unit: null }
    }
    case 'pace': {
      const km = num(a.km) ?? (num(a.distanceM) != null ? a.distanceM / 1000 : null)
      const s = num(a.durationS) ?? (num(a.min) != null ? a.min * 60 : null)
      if (!km || !s) return null
      const per = unit === 'mi' ? s / (km * 0.621371) : s / km
      if (!isFinite(per) || per <= 0 || per > 3600) return null
      return { value: clock(Math.round(per)), unit: unit === 'mi' ? '/mi' : '/km' }
    }
    case 'speed': {
      const km = num(a.km) ?? (num(a.distanceM) != null ? a.distanceM / 1000 : null)
      const s = num(a.durationS) ?? (num(a.min) != null ? a.min * 60 : null)
      if (!km || !s) return null
      const kph = km / (s / 3600)
      if (!isFinite(kph) || kph <= 0) return null
      return speedUnit === 'mph' ? { value: (kph * 0.621371).toFixed(1), unit: 'mph' } : { value: kph.toFixed(1), unit: 'km/h' }
    }
    case 'elevation': {
      const m = num(a.elevationM)
      return m == null || m <= 0 ? null : { value: String(Math.round(m)), unit: 'm' }
    }
    case 'hrAvg': {
      const hr = num(a.avgHr)
      return hr == null || hr <= 0 ? null : { value: String(Math.round(hr)), unit: 'bpm' }
    }
    case 'hrMax': {
      const hr = num(a.maxHr)
      return hr == null || hr <= 0 ? null : { value: String(Math.round(hr)), unit: 'bpm' }
    }
    case 'calories': {
      const c = num(a.calories)
      return c == null || c <= 0 ? null : { value: String(Math.round(c)), unit: 'kcal' }
    }
    case 'steps': {
      const st = num(a.steps)
      return st == null || st <= 0 ? null : { value: String(Math.round(st)), unit: null }
    }
    case 'laps': {
      const l = num(a.laps)
      return l == null || l <= 0 ? null : { value: String(Math.round(l)), unit: null }
    }
    case 'swolf': {
      const w = num(a.swolf)
      return w == null || w <= 0 ? null : { value: String(Math.round(w)), unit: null }
    }
    case 'strokes': {
      const s = num(a.strokes)
      return s == null || s <= 0 ? null : { value: String(Math.round(s)), unit: null }
    }
    case 'strokeType': {
      const s = typeof a.strokeType === 'string' ? a.strokeType.trim() : ''
      return s ? { value: s, unit: null } : null
    }
    default: return null
  }
}

const STAT_LABEL = {
  distance: 'Distance', time: 'Time', pace: 'Pace', speed: 'Speed', elevation: 'Elevation',
  hrAvg: 'Avg HR', hrMax: 'Max HR', calories: 'Calories', steps: 'Steps', laps: 'Laps',
  swolf: 'SWOLF', strokes: 'Strokes', strokeType: 'Stroke',
}
export const statLabel = id => STAT_LABEL[id] || id

/** Seconds as 1:02:03 or 42:10, the way a watch shows a session. */
export function clock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  const pad = n => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** The options as the card understands them, with anything unknown put back to its default. */
export function normalizeOptions(o = {}) {
  const one = (v, list, fallback) => (list.includes(v) ? v : fallback)
  const extras = Array.isArray(o.extras) ? EXTRAS.filter(x => o.extras.includes(x)) : ['route', 'date', 'logo']
  const order = Array.isArray(o.stats) && o.stats.length
    ? o.stats.filter((s, i) => STATS.includes(s) && o.stats.indexOf(s) === i)
    : []
  return {
    layout: one(o.layout, LAYOUTS, 'stack'),
    stats: order,
    statsMode: order.length ? 'picked' : 'auto',
    colour: one(o.colour, COLOURS, 'white'),
    darken: one(o.darken, DARKEN, 'medium'),
    extras,
    story: one(o.story, STORIES, 'night'),
  }
}

/**
 * What the card says. `activity` is either one of the app's own activity entries
 * (`{ sport, min, km, d, title }`) or a richer one from the merged API (with HR, elevation,
 * splits, streams); the card shows whatever is there and nothing it is not.
 */
export function activityCardModel(activity, options = {}, prefs = {}) {
  const opts = normalizeOptions(options)
  const a = activity || {}
  const sport = SPORT_LABEL[a.sport] ? a.sport : 'other'
  const ids = opts.statsMode === 'picked' ? opts.stats : autoStats(sport)
  const stats = ids
    .map(id => ({ id, label: statLabel(id), ...(statValue(id, a, prefs) || {}) }))
    .filter(s => s.value != null)
  return {
    sport,
    sportLabel: SPORT_LABEL[sport],
    title: typeof a.title === 'string' && a.title.trim() ? a.title.trim() : SPORT_LABEL[sport],
    date: a.d || null,
    layout: opts.layout,
    colour: opts.colour === 'sport' ? SPORT_COLOUR[sport] || SPORT_COLOUR.other : opts.colour,
    darken: darkenAlpha(opts.darken),
    extras: opts.extras,
    stats,
    route: Array.isArray(a.route) && a.route.length > 1 ? a.route : null,
    splits: Array.isArray(a.splits) ? a.splits.filter(s => s && typeof s.paceS === 'number') : [],
    zones: Array.isArray(a.zones) ? a.zones.filter(z => z && typeof z.sec === 'number') : [],
    hr: Array.isArray(a.hrStream) && a.hrStream.length > 1 ? a.hrStream : null,
  }
}

// The card's own type scale, at the 1080-wide story size. Everything is in fractions of the
// width, so the same layout works at 1080x1920, 1080x1080 and the smaller previews.
const T = { title: 0.062, big: 0.115, unit: 0.032, label: 0.03, line: 0.028, small: 0.024 }

/**
 * The card as a list of drawing operations, in paint order. Pure: the same model and size always
 * give the same list, which is what the tests check and what makes the phone and the browser draw
 * the same picture.
 */
export function layoutActivityCard(model, { width = 1080, height = 1920 } = {}) {
  const ops = []
  const W = width, H = height
  const pad = Math.round(W * 0.07)
  const ink = model.colour === 'black' ? '#0c0e12' : '#ffffff'
  const big = Math.round(W * T.big), unitSize = Math.round(W * T.unit), labelSize = Math.round(W * T.label)
  const titleSize = Math.round(W * T.title), lineSize = Math.round(W * T.line)
  const withExtras = x => model.extras.includes(x)
  const gap = Math.round(H * 0.02)

  // Where the numbers sit, per layout. `map` gives the route the top two thirds and one line of
  // stats at the foot; `row` puts them in a single line; `card` wraps them in a panel.
  const box = model.layout === 'row' ? { x: pad, y: Math.round(H * 0.46), w: W - pad * 2, row: true }
    : model.layout === 'map' ? { x: pad, y: Math.round(H * 0.8), w: W - pad * 2, row: true }
      : model.layout === 'card' ? { x: pad, y: Math.round(H * 0.42), w: W - pad * 2, panel: true }
        : { x: pad, y: Math.round(H * 0.3), w: W - pad * 2 }

  // The scrim, when a photo is behind the numbers. Off draws nothing at all, so a transparent
  // sticker stays transparent.
  const rowH = Math.round(big * 1.45)
  const stackRow = i => (i === 0 ? big : Math.round(big * 0.62)) + labelSize * 1.6 + Math.round(H * 0.016)
  const stackH = model.stats.reduce((h, _, i) => h + stackRow(i), 0)
  if (model.darken > 0) {
    if (box.row) {
      ops.push({ kind: 'scrim', x: 0, y: box.y - Math.round(big * 0.72), w: W, h: rowH, alpha: model.darken })
    } else if (box.panel) {
      ops.push({ kind: 'panel', x: box.x - pad / 2, y: box.y - Math.round(big * 0.72), w: box.w + pad, h: stackH + Math.round(big * 0.9), r: Math.round(W * 0.03), alpha: model.darken })
    } else {
      ops.push({ kind: 'scrim', x: 0, y: box.y - Math.round(big * 0.72), w: W, h: stackH + Math.round(big * 0.9), alpha: model.darken })
    }
  }

  // The title and the sport, at the top, always: a card with numbers and no name says nothing.
  ops.push({ kind: 'text', text: model.title, x: pad, y: Math.round(H * 0.12), size: titleSize, weight: '700', colour: ink })
  ops.push({ kind: 'text', text: model.sportLabel.toUpperCase(), x: pad, y: Math.round(H * 0.12) + Math.round(titleSize * 1.5), size: labelSize, weight: '600', colour: ink, alpha: 0.72, spacing: Math.round(labelSize * 0.12) })

  // The numbers. Row layouts give the first three the same weight; the others make the first
  // stat the card's own big number.
  let statsBottom = box.y
  if (box.row) {
    const each = box.w / Math.max(1, Math.min(3, model.stats.length))
    model.stats.slice(0, 3).forEach((s, i) => {
      const x = box.x + each * i
      ops.push({ kind: 'text', text: s.value, x, y: box.y, size: Math.round(big * 0.72), weight: '700', colour: ink })
      const vw = estimateWidth(s.value, Math.round(big * 0.72), '700')
      if (s.unit) ops.push({ kind: 'text', text: s.unit, x: x + vw + Math.round(W * 0.012), y: box.y + Math.round(big * 0.06), size: unitSize, weight: '600', colour: ink, alpha: 0.8 })
      ops.push({ kind: 'text', text: s.label.toUpperCase(), x, y: box.y + Math.round(big * 0.42), size: labelSize, weight: '600', colour: ink, alpha: 0.66, spacing: Math.round(labelSize * 0.1) })
    })
    statsBottom = box.y + rowH
  } else {
    let y = box.y
    model.stats.forEach((s, i) => {
      const size = i === 0 ? big : Math.round(big * 0.62)
      ops.push({ kind: 'text', text: s.value, x: box.x, y, size, weight: '700', colour: ink })
      const vw = estimateWidth(s.value, size, '700')
      if (s.unit) ops.push({ kind: 'text', text: s.unit, x: box.x + vw + Math.round(W * 0.016), y, size: unitSize, weight: '600', colour: ink, alpha: 0.8 })
      ops.push({ kind: 'text', text: s.label.toUpperCase(), x: box.x, y: y + labelSize * 1.6, size: labelSize, weight: '600', colour: ink, alpha: 0.66, spacing: Math.round(labelSize * 0.1) })
      y += stackRow(i)
    })
    statsBottom = y
  }

  // Everything below the numbers is stacked under them, never over them: the route first (it is
  // the tallest), then the heart-rate line, then the splits. The date and the wordmark stay at the
  // foot. A card whose numbers already fill it drops the bands it cannot fit rather than drawing
  // them across the numbers.
  const foot = Math.round(H * 0.93)
  let y = statsBottom + gap
  // The lines under the route get their room first, so a card with a heart-rate graph and splits
  // does not lose one of them to the route's band.
  const hrRoom = model.hr && withExtras('heartRate') ? Math.round(H * 0.07) + gap : 0
  const splitRoom = model.splits.length && withExtras('splits') ? Math.round(H * 0.03) + gap : 0
  if (model.route && withExtras('route')) {
    const h = model.layout === 'map'
      ? Math.round(H * 0.52)
      : Math.min(Math.round(H * 0.2), foot - y - hrRoom - splitRoom)
    const box2 = model.layout === 'map'
      ? { x: pad, y: Math.round(H * 0.17), w: W - pad * 2, h }
      // A band shorter than this turns a long, flat route into a squiggle in the middle of the
      // card. Below it the route is dropped instead, and the lines under it keep the room.
      : h >= H * 0.09 ? { x: pad, y, w: W - pad * 2, h } : null
    if (box2) {
      ops.push(...routeOps(model, box2, { width: Math.round(W * 0.008), colour: model.colour === 'white' ? '#ffffff' : model.colour === 'black' ? '#0c0e12' : model.colour }))
      if (model.layout !== 'map') y += h + gap
    }
  }
  if (model.hr && withExtras('heartRate') && foot - y > H * 0.06) {
    const h = Math.min(Math.round(H * 0.07), foot - y - gap * 2)
    ops.push({ kind: 'polyline', points: fitSeries(model.hr.map(p => p.bpm ?? p.v ?? 0), { x: pad, y, w: W - pad * 2, h }), width: Math.round(W * 0.004), colour: '#f43f5e' })
    y += h + gap
  }
  if (model.splits.length && withExtras('splits') && foot - y > H * 0.03) {
    const h = Math.min(Math.round(H * 0.03), foot - y - gap)
    const fastest = model.splits.reduce((best, s, i) => (s.paceS < model.splits[best].paceS ? i : best), 0)
    const each = (W - pad * 2) / model.splits.length
    const slowest = Math.max(...model.splits.map(s => s.paceS))
    model.splits.forEach((s, i) => {
      const bh = Math.max(Math.round(h * 0.25), Math.round(h * (1 - (s.paceS / slowest) * 0.7)))
      ops.push({ kind: 'rect', x: Math.round(pad + each * i + each * 0.15), y: y + (h - bh), w: Math.max(2, Math.round(each * 0.7)), h: bh, colour: ink, alpha: i === fastest ? 0.95 : 0.42 })
    })
  }
  if (withExtras('date') && model.date) {
    ops.push({ kind: 'text', text: model.date, x: pad, y: Math.round(H * 0.96), size: lineSize, weight: '600', colour: ink, alpha: 0.8 })
  }
  if (withExtras('logo')) {
    ops.push({ kind: 'text', text: 'openGym', x: W - pad, y: Math.round(H * 0.96), size: lineSize, weight: '700', colour: ink, alpha: 0.9, align: 'right' })
  }
  return { width: W, height: H, ops }
}

// A rough width for a string at a size, for placing a unit beside its number. Deliberately
// generous: an over-wide estimate leaves a gap, an under-wide one overlaps.
export function estimateWidth(text, size, weight = '400') {
  const per = weight === '700' ? 0.62 : weight === '600' ? 0.58 : 0.55
  return Math.round(String(text).length * size * per)
}

/**
 * The route on the card: over a real map when the caller has one for this exact box, otherwise
 * the plain line it has always drawn. The map arrives as a canvas already sized to the box and
 * the route's points already placed on it (lib/card-map.js), so the line and the streets agree -
 * a map under a line fitted separately would be a decoration, not a route.
 */
export function routeOps(model, box, style) {
  const map = model.map
  const same = map && map.box && map.box.x === box.x && map.box.y === box.y
    && map.box.w === box.w && map.box.h === box.h && Array.isArray(map.points) && map.points.length > 1
  const ops = []
  if (same) {
    ops.push({ kind: 'image', canvas: map.canvas, x: box.x, y: box.y, w: box.w, h: box.h, radius: Math.round(Math.min(box.w, box.h) * 0.06) })
  }
  // The map's points are in the box's own coordinates; the card draws in card coordinates, so
  // they move to where the box sits.
  const points = same ? map.points.map(([x, y]) => [x + box.x, y + box.y]) : fitRoute(model.route, box)
  ops.push({
    kind: 'polyline',
    points,
    box,
    ...style,
  })
  return ops
}

/** A route's points scaled into a box, keeping its shape (the smaller of the two ratios). */
export function fitRoute(route, box) {
  const xs = route.map(p => p[1] ?? p.lon ?? p[0] ?? 0)
  const ys = route.map(p => p[0] ?? p.lat ?? 0)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const spanX = maxX - minX || 1, spanY = maxY - minY || 1
  const s = Math.min(box.w / spanX, box.h / spanY)
  const offX = box.x + (box.w - spanX * s) / 2, offY = box.y + (box.h - spanY * s) / 2
  return route.map((p, i) => [offX + (xs[i] - minX) * s, offY + (maxY - ys[i]) * s])
}

/** A series (heart rate, elevation) as a line in a box, y inverted so high is up. */
export function fitSeries(values, box) {
  const lo = Math.min(...values), hi = Math.max(...values)
  const span = hi - lo || 1
  return values.map((v, i) => [box.x + (box.w * i) / Math.max(1, values.length - 1), box.y + box.h - ((v - lo) / span) * box.h])
}

/**
 * Paint a layout onto a 2D context. Every operation is a plain shape or a string, so this is the
 * only part that needs a canvas and everything above it is testable without one.
 */
export function drawActivityCard(ctx, layout, { family = 'system-ui, sans-serif' } = {}) {
  for (const op of layout.ops) {
    ctx.save?.()
    if (op.alpha != null) ctx.globalAlpha = op.alpha
    if (op.kind === 'background') {
      const g = ctx.createLinearGradient?.(0, 0, 0, layout.height)
      if (g && op.to) { g.addColorStop(0, op.from); g.addColorStop(1, op.to); ctx.fillStyle = g } else ctx.fillStyle = op.from
      ctx.fillRect(0, 0, layout.width, layout.height)
    } else if (op.kind === 'circle') {
      ctx.fillStyle = op.colour
      ctx.beginPath?.()
      ctx.arc?.(op.x, op.y, op.r, 0, Math.PI * 2)
      ctx.fill()
    } else if (op.kind === 'scrim') {
      ctx.fillStyle = '#000000'
      ctx.fillRect(op.x, op.y, op.w, op.h)
    } else if (op.kind === 'panel') {
      ctx.fillStyle = op.colour || '#000000'
      roundPath(ctx, op.x, op.y, op.w, op.h, op.r)
      ctx.fill()
    } else if (op.kind === 'rect') {
      ctx.fillStyle = op.colour
      ctx.fillRect(op.x, op.y, op.w, op.h)
    } else if (op.kind === 'image') {
      // A map behind the route: drawn into its box, rounded like the card's own panels.
      if (op.canvas) {
        roundPath(ctx, op.x, op.y, op.w, op.h, op.radius || 0)
        ctx.save?.()
        ctx.clip?.()
        ctx.drawImage?.(op.canvas, op.x, op.y, op.w, op.h)
        ctx.restore?.()
      }
    } else if (op.kind === 'polyline') {
      ctx.strokeStyle = op.colour
      ctx.lineWidth = op.width
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.beginPath()
      op.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
    } else if (op.kind === 'text') {
      ctx.fillStyle = op.colour
      ctx.font = `${op.weight || '400'} ${op.size}px ${family}`
      ctx.textAlign = op.align === 'center' ? 'center' : op.align === 'right' ? 'right' : 'left'
      ctx.fillText(op.text, op.x, op.y)
    }
    ctx.restore?.()
  }
}

function roundPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

// ---------------------------------------------------------------- the two story designs
//
// FitShare ships two full designs of its own beside the plain card: Night and Race bib, both at
// 1080x1920. They are not the card with different colours - the layout is its own - so they get
// their own function and share only the model and the painter.

/** The palette of each story design: background, ink, and the accent that carries the number. */
export const STORY_PALETTE = {
  night: { bg: '#0b1020', bg2: '#161d33', ink: '#f7f9ff', dim: '#9aa6c4', accent: '#a3e635' },
  bib: { bg: '#f4f1ea', bg2: '#e6e1d4', ink: '#12151b', dim: '#5b6472', accent: '#e11d48' },
}

/**
 * A story, as drawing operations. `design` is `night` or `bib`; the numbers come from the same
 * model the card uses, so a person picks their stats once and gets both pictures.
 */
export function layoutStory(model, { design = 'night', width = 1080, height = 1920 } = {}) {
  const W = width, H = height
  const pal = STORY_PALETTE[design] || STORY_PALETTE.night
  const pad = Math.round(W * 0.08)
  const ops = [{ kind: 'background', from: pal.bg, to: pal.bg2 }]
  const main = model.stats[0]
  const rest = model.stats.slice(1, 5)
  const labelSize = Math.round(W * 0.028)

  if (design === 'bib') {
    // The bib: a white plate with a pin at each corner, the number in the middle, the name across
    // the top and the rest of the numbers in a row at the foot.
    const plate = { x: pad, y: Math.round(H * 0.22), w: W - pad * 2, h: Math.round(H * 0.42), r: Math.round(W * 0.02) }
    ops.push({ kind: 'panel', x: plate.x, y: plate.y, w: plate.w, h: plate.h, r: plate.r, alpha: 1, colour: '#ffffff' })
    for (const [px, py] of [[plate.x + 30, plate.y + 30], [plate.x + plate.w - 30, plate.y + 30], [plate.x + 30, plate.y + plate.h - 30], [plate.x + plate.w - 30, plate.y + plate.h - 30]]) {
      ops.push({ kind: 'circle', x: px, y: py, r: 10, colour: pal.dim, alpha: 0.5 })
    }
    ops.push({ kind: 'text', text: model.title.toUpperCase(), x: plate.x + plate.w / 2, y: plate.y + Math.round(H * 0.05), size: Math.round(W * 0.045), weight: '700', colour: pal.ink, align: 'center' })
    if (main) {
      ops.push({ kind: 'text', text: main.value, x: plate.x + plate.w / 2, y: plate.y + Math.round(plate.h * 0.55), size: Math.round(W * 0.2), weight: '700', colour: pal.ink, align: 'center' })
      ops.push({ kind: 'text', text: [main.label.toUpperCase(), main.unit].filter(Boolean).join('  '), x: plate.x + plate.w / 2, y: plate.y + Math.round(plate.h * 0.68), size: labelSize, weight: '600', colour: pal.dim, align: 'center', spacing: Math.round(labelSize * 0.14) })
    }
    ops.push({ kind: 'text', text: model.date || '', x: plate.x + plate.w / 2, y: plate.y + plate.h - Math.round(H * 0.03), size: Math.round(W * 0.026), weight: '600', colour: pal.dim, align: 'center' })
    const each = (W - pad * 2) / Math.max(1, rest.length)
    rest.forEach((s, i) => {
      const x = pad + each * i + each / 2
      ops.push({ kind: 'text', text: s.value, x, y: Math.round(H * 0.76), size: Math.round(W * 0.07), weight: '700', colour: pal.ink, align: 'center' })
      ops.push({ kind: 'text', text: s.label.toUpperCase(), x, y: Math.round(H * 0.76) + Math.round(W * 0.05), size: labelSize, weight: '600', colour: pal.dim, align: 'center', spacing: Math.round(labelSize * 0.1) })
    })
    ops.push({ kind: 'text', text: model.sportLabel.toUpperCase(), x: W / 2, y: Math.round(H * 0.09), size: Math.round(W * 0.03), weight: '600', colour: pal.dim, align: 'center', spacing: Math.round(W * 0.006) })
    ops.push({ kind: 'text', text: 'openGym', x: W / 2, y: Math.round(H * 0.93), size: Math.round(W * 0.028), weight: '700', colour: pal.dim, align: 'center' })
    return { width: W, height: H, design, palette: pal, ops }
  }

  // Night: the route as a faint line behind everything, the sport small at the top, the title, the
  // big number with a rule under it, then the rest of the numbers as label-and-value rows. Every
  // block is placed from the one above it, so a long title or a tall number never lands on the next
  // line (the first render did exactly that).
  if (model.route) {
    ops.push(...routeOps(model, { x: pad, y: Math.round(H * 0.12), w: W - pad * 2, h: Math.round(H * 0.4) }, { width: Math.round(W * 0.006), colour: pal.accent, alpha: 0.35 }))
  }
  ops.push({ kind: 'text', text: model.sportLabel.toUpperCase(), x: pad, y: Math.round(H * 0.08), size: Math.round(W * 0.03), weight: '600', colour: pal.dim, spacing: Math.round(W * 0.006) })
  ops.push({ kind: 'text', text: model.title, x: pad, y: Math.round(H * 0.6), size: Math.round(W * 0.07), weight: '700', colour: pal.ink })
  if (main) {
    const bigSize = Math.round(W * 0.12)
    const baseline = Math.round(H * 0.71)
    ops.push({ kind: 'text', text: main.value, x: pad, y: baseline, size: bigSize, weight: '700', colour: pal.accent })
    const vw = estimateWidth(main.value, bigSize, '700')
    if (main.unit) ops.push({ kind: 'text', text: main.unit, x: pad + vw + Math.round(W * 0.012), y: baseline, size: Math.round(W * 0.035), weight: '600', colour: pal.ink })
    ops.push({ kind: 'rect', x: pad, y: Math.round(H * 0.735), w: Math.round(W * 0.18), h: Math.round(H * 0.004), colour: pal.accent })
    ops.push({ kind: 'text', text: main.label.toUpperCase(), x: pad, y: Math.round(H * 0.775), size: labelSize, weight: '600', colour: pal.dim, spacing: Math.round(labelSize * 0.14) })
  }
  rest.slice(0, 4).forEach((s, i) => {
    const y = Math.round(H * 0.82) + i * Math.round(H * 0.04)
    ops.push({ kind: 'text', text: s.label.toUpperCase(), x: pad, y, size: labelSize, weight: '600', colour: pal.dim, spacing: Math.round(labelSize * 0.12) })
    ops.push({ kind: 'text', text: s.unit ? `${s.value} ${s.unit}` : s.value, x: W - pad, y, size: Math.round(W * 0.04), weight: '700', colour: pal.ink, align: 'right' })
  })
  ops.push({ kind: 'text', text: model.date || '', x: pad, y: Math.round(H * 0.975), size: Math.round(W * 0.026), weight: '600', colour: pal.dim })
  ops.push({ kind: 'text', text: 'openGym', x: W - pad, y: Math.round(H * 0.975), size: Math.round(W * 0.026), weight: '700', colour: pal.dim, align: 'right' })
  return { width: W, height: H, design, palette: pal, ops }
}
