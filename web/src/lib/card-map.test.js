// The card's map: Web Mercator arithmetic, one zoom for the whole route, and a backdrop that is
// only ever built from tiles that actually arrived.
import { describe, it, expect } from 'vitest'
import { project, routePoints, fitZoom, routeInBox, tilesFor, mapBackdrop, drawRoute } from './card-map.js'

// Six fixes over Bengaluru, the same shape as the GPX used for the live check.
const ROUTE = [
  [12.9757, 77.6062], [12.974, 77.604], [12.9725, 77.6015],
  [12.971, 77.599], [12.9695, 77.5965], [12.968, 77.594],
]

describe('project', () => {
  it('is Web Mercator at the zoom it is given', () => {
    // At z15 the first fix lands in tile 23447, 15192: the tile the live map fetched.
    const [x, y] = project(12.9757, 77.6062, 15)
    expect(Math.floor(x / 256)).toBe(23447)
    expect(Math.floor(y / 256)).toBe(15192)
  })
  it('doubles with each zoom', () => {
    const [x15] = project(12.9757, 77.6062, 15)
    const [x16] = project(12.9757, 77.6062, 16)
    expect(x16).toBeCloseTo(x15 * 2, 6)
  })
})

describe('routePoints', () => {
  it('drops what is not a fix, the same rule the live map uses', () => {
    expect(routePoints([[12.9, 77.6], [0, 0], [null, 2], [95, 10], [12.8, 77.5]])).toEqual([[12.9, 77.6], [12.8, 77.5]])
  })
})

describe('fitZoom and routeInBox', () => {
  it('keeps the whole route inside the box', () => {
    const box = { x: 0, y: 0, w: 900, h: 400 }
    const zoom = fitZoom(ROUTE, box)
    const { points } = routeInBox(ROUTE, box, zoom)
    const xs = points.map(p => p[0])
    const ys = points.map(p => p[1])
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...xs)).toBeLessThanOrEqual(box.w)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...ys)).toBeLessThanOrEqual(box.h)
  })
  it('uses one zoom for the whole route, never a crop', () => {
    const small = fitZoom(ROUTE, { x: 0, y: 0, w: 300, h: 300 })
    const big = fitZoom(ROUTE, { x: 0, y: 0, w: 1200, h: 1200 })
    expect(big).toBeGreaterThan(small)
  })
})

describe('tilesFor', () => {
  it('asks for every tile the box touches, and no more than it needs', () => {
    const zoom = 15
    const { left, top } = routeInBox(ROUTE, { x: 0, y: 0, w: 512, h: 512 }, zoom)
    const tiles = tilesFor({ w: 512, h: 512 }, left, top, zoom)
    expect(tiles.length).toBeGreaterThan(0)
    expect(tiles.every(t => t.z === zoom)).toBe(true)
    const xs = tiles.map(t => t.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(3)
  })
})

describe('mapBackdrop', () => {
  it('returns null when not one tile arrives, so the card falls back instead of pretending', async () => {
    const made = await mapBackdrop(ROUTE, { x: 0, y: 0, w: 400, h: 300 }, { load: async () => null })
    expect(made).toBeNull()
  })
  it('returns null for a route with fewer than two fixes', async () => {
    expect(await mapBackdrop([[12.9, 77.6]], { x: 0, y: 0, w: 400, h: 300 })).toBeNull()
  })
  it('places the route on the canvas it returns', async () => {
    const fake = { width: 256, height: 256 }
    const ctx = { fillRect() {}, drawImage() {}, set fillStyle(v) {} }
    const makeCanvas = () => ({ width: 0, height: 0, getContext: () => ctx })
    const made = await mapBackdrop(ROUTE, { x: 0, y: 0, w: 400, h: 300 }, { load: async () => fake, makeCanvas })
    expect(made).not.toBeNull()
    expect(made.points.length).toBe(ROUTE.length)
    expect(made.points.every(([x, y]) => x >= 0 && x <= 400 && y >= 0 && y <= 300)).toBe(true)
    expect(made.attribution).toContain('OpenStreetMap')
  })
})

describe('drawRoute', () => {
  it('draws every point it is given, with a dot at each end', () => {
    const calls = []
    const ctx = {
      save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
      moveTo: (...a) => calls.push(['moveTo', ...a]),
      lineTo: (...a) => calls.push(['lineTo', ...a]),
      arc: (...a) => calls.push(['arc', ...a]),
      set strokeStyle(v) {}, set fillStyle(v) {}, set lineWidth(v) {}, set lineJoin(v) {}, set lineCap(v) {},
    }
    drawRoute(ctx, ROUTE.map(([lat, lon]) => [lat, lon]), { width: 8 })
    expect(calls.filter(c => c[0] === 'moveTo').length).toBe(1)
    expect(calls.filter(c => c[0] === 'lineTo').length).toBe(ROUTE.length - 1)
    expect(calls.filter(c => c[0] === 'arc').length).toBe(2)
  })
})
