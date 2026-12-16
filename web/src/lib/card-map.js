// A map behind the route on a share card: real OpenStreetMap tiles, drawn on a canvas.
//
// The card is drawn at its final size (1080x1920 for a story, 1200x630 for the wide card) and
// exported as a PNG, so the map has to be composited the same way: tiles fetched, placed by
// Web Mercator arithmetic, then the route drawn over them in the card's own colour. Nothing is
// screenshotted, and nothing is invented: if the tiles cannot be fetched the caller is handed
// null and draws its plain card instead of a grey pretend-map.
//
// The tiles are OpenStreetMap's own, the same ones TrackMap and GymMap use (lib/gym-places.js),
// which need no key and allow this use under their tile policy: a handful of tiles, attribution
// shown. There is no other layer, no style of our own, and no paid service.
import { TILES } from './gym-places.js'

const TILE = 256
const MAX_ZOOM = 17

/** The global pixel position of a coordinate at a zoom (Web Mercator, as Leaflet does it). */
export function project(lat, lon, zoom) {
  const scale = TILE * 2 ** zoom
  const rad = (lat * Math.PI) / 180
  return [
    ((lon + 180) / 360) * scale,
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale,
  ]
}

const finite = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && !(p[0] === 0 && p[1] === 0)

/** The points a card can draw: real fixes only, the same rule the live map uses. */
export const routePoints = route => (Array.isArray(route) ? route.filter(finite) : [])

/**
 * The closest zoom at which the whole route fits inside the box, with a margin.
 * One zoom for the whole route, never a crop: a card that clipped the route would be lying
 * about where the person went.
 */
export function fitZoom(points, box, { maxZoom = MAX_ZOOM, margin = 0.1 } = {}) {
  const pad = Math.min(box.w, box.h) * margin
  const innerW = Math.max(1, box.w - pad * 2)
  const innerH = Math.max(1, box.h - pad * 2)
  for (let z = maxZoom; z >= 1; z -= 1) {
    const xy = points.map(([lat, lon]) => project(lat, lon, z))
    const w = Math.max(...xy.map(p => p[0])) - Math.min(...xy.map(p => p[0]))
    const h = Math.max(...xy.map(p => p[1])) - Math.min(...xy.map(p => p[1]))
    if (w <= innerW && h <= innerH) return z
  }
  return 1
}

/** Where the route's points land inside the box, in the box's own coordinates. */
export function routeInBox(points, box, zoom) {
  const xy = points.map(([lat, lon]) => project(lat, lon, zoom))
  const minX = Math.min(...xy.map(p => p[0]))
  const maxX = Math.max(...xy.map(p => p[0]))
  const minY = Math.min(...xy.map(p => p[1]))
  const maxY = Math.max(...xy.map(p => p[1]))
  const left = (minX + maxX) / 2 - box.w / 2
  const top = (minY + maxY) / 2 - box.h / 2
  return {
    left,
    top,
    points: xy.map(([x, y]) => [x - left, y - top]),
  }
}

/** The tiles a box needs, as {z, x, y} addresses. */
export function tilesFor(box, left, top, zoom) {
  const x0 = Math.floor(left / TILE)
  const x1 = Math.floor((left + box.w) / TILE)
  const y0 = Math.floor(top / TILE)
  const y1 = Math.floor((top + box.h) / TILE)
  const out = []
  for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) out.push({ z: zoom, x, y })
  return out
}

export const tileUrl = (t, template = TILES.url) =>
  template.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y)

/** Load one tile as an image. Resolves to null when it cannot be fetched. */
export function loadTile(url) {
  return new Promise(resolve => {
    if (typeof Image === 'undefined') { resolve(null); return }
    const img = new Image()
    img.crossOrigin = 'anonymous'   // OSM sends Access-Control-Allow-Origin: *, so the canvas stays readable
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/**
 * The backdrop for one box: a canvas of exactly that size with the tiles in it, and the route's
 * points already placed on it. `null` when there is nothing real to draw (fewer than two fixes,
 * no canvas, or not one tile arrived) - the caller falls back to its plain card.
 */
export async function mapBackdrop(route, box, { load = loadTile, maxZoom = MAX_ZOOM, scrim = 0.35, makeCanvas } = {}) {
  const points = routePoints(route)
  if (points.length < 2) return null
  const create = makeCanvas || (typeof document === 'undefined' ? null : () => document.createElement('canvas'))
  if (!create) return null
  const canvas = create()
  canvas.width = Math.max(1, Math.round(box.w))
  canvas.height = Math.max(1, Math.round(box.h))
  const ctx = canvas.getContext?.('2d')
  if (!ctx) return null

  const zoom = fitZoom(points, box, { maxZoom })
  const { left, top, points: placed } = routeInBox(points, box, zoom)
  const wanted = tilesFor(box, left, top, zoom)
  const loaded = await Promise.all(wanted.map(async t => ({ t, img: await load(tileUrl(t)) })))
  const arrived = loaded.filter(entry => entry.img)
  if (!arrived.length) return null

  ctx.fillStyle = '#0c0e12'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const { t, img } of arrived) {
    const dx = t.x * TILE - left
    const dy = t.y * TILE - top
    try { ctx.drawImage(img, dx, dy, TILE, TILE) } catch (e) { /* a tile that will not draw is skipped */ }
  }
  if (scrim > 0) {
    // Dark enough for white numbers and a bright line to read, light enough to see the streets.
    ctx.fillStyle = `rgba(8, 10, 14, ${scrim})`
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  return { canvas, points: placed, zoom, tiles: arrived.length, box, attribution: TILES.attribution }
}

/** The route drawn over a backdrop, in the card's colour, with a dot at each end. */
export function drawRoute(ctx, points, { colour = '#a3e635', width = 8 } = {}) {
  if (!points || points.length < 2) return
  ctx.save()
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
  const [sx, sy] = points[0]
  const [ex, ey] = points[points.length - 1]
  ctx.fillStyle = '#ffffff'
  ctx.beginPath(); ctx.arc(sx, sy, width * 0.9, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = colour
  ctx.beginPath(); ctx.arc(ex, ey, width * 0.9, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}
