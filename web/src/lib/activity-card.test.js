// The activity share card (#19): FitShare's option set, drawn by us. These tests pin what the card
// says and where it puts it, without a canvas: the layout is a list of operations, so a wrong
// placement or a missing number is visible as data.
import { describe, expect, it } from 'vitest'
import {
  LAYOUTS, STATS, STORIES, STORY_PALETTE, autoStats, activityCardModel, layoutActivityCard, layoutStory, normalizeOptions, clock,
  darkenAlpha, estimateWidth, fitRoute, fitSeries, drawActivityCard, SPORT_COLOUR,
} from './activity-card.js'

const RUN = { sport: 'run', d: '2026-12-14', km: 8.1, min: 42, elevationM: 96, avgHr: 148, maxHr: 171, calories: 512 }
const RIDE = { sport: 'ride', d: '2026-12-13', km: 42.4, min: 96, avgHr: 132 }
const SWIM = { sport: 'swim', d: '2026-12-12', km: 1.5, min: 34, swolf: 38, strokes: 720, strokeType: 'Freestyle' }
const BARE = { sport: 'football', d: '2026-12-11', min: 90 }

const ids = model => model.stats.map(s => s.id)

describe('auto, by sport', () => {
  it('gives a run its distance, time and pace, and a ride its speed instead', () => {
    expect(ids(activityCardModel(RUN))).toEqual(['distance', 'time', 'pace', 'elevation', 'hrAvg'])
    // No elevation on this ride, so the card does not invent one.
    expect(ids(activityCardModel(RIDE))).toEqual(['distance', 'time', 'speed', 'hrAvg'])
    expect(ids(activityCardModel(RIDE))).not.toContain('pace')
  })

  it('gives a swim SWOLF and strokes, which is what a swim is measured by', () => {
    const swim = activityCardModel(SWIM)
    expect(ids(swim)).toEqual(['distance', 'time', 'swolf', 'strokes', 'strokeType'])
    expect(swim.stats.find(s => s.id === 'strokeType').value).toBe('Freestyle')
  })

  it('shows only what the activity actually has', () => {
    // A football session with nothing but a duration: no invented distance, no invented pace.
    expect(ids(activityCardModel(BARE))).toEqual(['time', 'calories'].filter(x => x === 'time'))
  })

  it('is a fresh list each time, so reordering one card never changes another', () => {
    const a = autoStats('run'); a.push('steps')
    expect(autoStats('run')).not.toContain('steps')
  })
})

describe('the order you pick is the order shown', () => {
  it('keeps the picked order and drops what the card cannot show', () => {
    const model = activityCardModel(RUN, { stats: ['calories', 'pace', 'steps', 'distance'] })
    expect(ids(model)).toEqual(['calories', 'pace', 'distance'])
    expect(model.stats[0].value).toBe('512')
  })

  it('drops an unknown id and a repeat, and falls back to auto when nothing is picked', () => {
    expect(ids(activityCardModel(RUN, { stats: ['time', 'time', 'nonsense'] }))).toEqual(['time'])
    expect(ids(activityCardModel(RUN, { stats: [] }))).toEqual(autoStats('run'))
    expect(normalizeOptions({ stats: ['time', 'time'] }).stats).toEqual(['time'])
  })
})

describe('units', () => {
  it('reads in miles and minutes per mile when the profile asks for miles', () => {
    const model = activityCardModel(RUN, {}, { unit: 'mi' })
    const dist = model.stats.find(s => s.id === 'distance')
    expect(dist.unit).toBe('mi')
    expect(Number(dist.value)).toBeCloseTo(5.03, 2)
    const pace = model.stats.find(s => s.id === 'pace')
    expect(pace.unit).toBe('/mi')
    // 8.1 km in 42 min is 5:11/km, which is 8:21/mi.
    expect(pace.value).toBe('8:21')
  })

  it('writes a time the way a watch does, with hours only when there are hours', () => {
    expect(clock(2520)).toBe('42:00')
    expect(clock(3661)).toBe('1:01:01')
    expect(clock(59)).toBe('0:59')
  })
})

describe('colour and darken', () => {
  it('takes the sport colour, or white, or black', () => {
    expect(activityCardModel(RUN, { colour: 'sport' }).colour).toBe(SPORT_COLOUR.run)
    expect(activityCardModel(RUN, { colour: 'white' }).colour).toBe('white')
    expect(activityCardModel(RUN, { colour: 'black' }).colour).toBe('black')
  })

  it('draws no scrim at all when darken is off, so a sticker stays transparent', () => {
    const off = layoutActivityCard(activityCardModel(RUN, { darken: 'off' }))
    expect(off.ops.some(o => o.kind === 'scrim' || o.kind === 'panel')).toBe(false)
    const strong = layoutActivityCard(activityCardModel(RUN, { darken: 'strong' }))
    expect(strong.ops.find(o => o.kind === 'scrim').alpha).toBe(darkenAlpha('strong'))
    expect(darkenAlpha('strong')).toBeGreaterThan(darkenAlpha('light'))
  })
})

describe('the four layouts', () => {
  it('stacks the numbers down the card in stack, and puts three in one line in row', () => {
    const stackModel = activityCardModel(RUN, { layout: 'stack', stats: ['distance', 'time', 'pace'] })
    const rowModel = activityCardModel(RUN, { layout: 'row', stats: ['distance', 'time', 'pace'] })
    // The numbers themselves, not the date, which also starts with a digit.
    const ys = (list, model) => list.ops.filter(o => o.kind === 'text' && model.stats.some(s => s.value === o.text)).map(o => o.y)
    expect(new Set(ys(layoutActivityCard(stackModel), stackModel)).size).toBe(3)
    expect(new Set(ys(layoutActivityCard(rowModel), rowModel)).size).toBe(1)
  })

  it('gives the route the top of the card in map, and only one line of numbers', () => {
    const route = Array.from({ length: 40 }, (_, i) => [12.9 + i * 0.001, 77.5 + Math.sin(i / 4) * 0.004])
    const mapModel = activityCardModel({ ...RUN, route }, { layout: 'map', stats: ['distance', 'time', 'pace'] })
    const map = layoutActivityCard(mapModel)
    const line = map.ops.find(o => o.kind === 'polyline')
    expect(line.points.length).toBe(40)
    expect(Math.min(...line.points.map(p => p[1]))).toBeLessThan(map.height * 0.3)
    expect(map.ops.filter(o => o.kind === 'text' && mapModel.stats.some(s => s.value === o.text)).length).toBe(3)
  })

  it('paints a panel behind the numbers in card, and nothing else does', () => {
    expect(layoutActivityCard(activityCardModel(RUN, { layout: 'card' })).ops.some(o => o.kind === 'panel')).toBe(true)
    expect(layoutActivityCard(activityCardModel(RUN, { layout: 'stack' })).ops.some(o => o.kind === 'panel')).toBe(false)
  })

  it('accepts every layout and every stat without falling over', () => {
    for (const layout of LAYOUTS) {
      for (const id of STATS) {
        const model = activityCardModel(RUN, { layout, stats: [id] })
        const out = layoutActivityCard(model)
        expect(out.ops.length).toBeGreaterThan(0)
        expect(out.ops.every(o => o.kind && (o.x == null || Number.isFinite(o.x)))).toBe(true)
      }
    }
  })
})

describe('extras', () => {
  it('marks the fastest split and leaves the others lighter', () => {
    const splits = [{ paceS: 300 }, { paceS: 260 }, { paceS: 330 }]
    const out = layoutActivityCard(activityCardModel({ ...RUN, splits }, { extras: ['splits'] }))
    const bars = out.ops.filter(o => o.kind === 'rect')
    expect(bars).toHaveLength(3)
    expect(bars[1].alpha).toBeGreaterThan(bars[0].alpha)
    expect(bars[0].alpha).toBe(bars[2].alpha)
  })

  it('draws the date and the wordmark only when they are switched on', () => {
    const withAll = layoutActivityCard(activityCardModel(RUN, { extras: ['date', 'logo'] }))
    expect(withAll.ops.filter(o => o.kind === 'text').map(o => o.text)).toEqual(expect.arrayContaining(['2026-12-14', 'openGym']))
    const withNone = layoutActivityCard(activityCardModel(RUN, { extras: [] }))
    expect(withNone.ops.filter(o => o.kind === 'text').map(o => o.text)).not.toContain('openGym')
  })

  it('draws a heart-rate line and a route only when the activity has them', () => {
    const hr = Array.from({ length: 20 }, (_, i) => ({ t: i * 60, bpm: 140 + (i % 5) }))
    const withHr = layoutActivityCard(activityCardModel({ ...RUN, hrStream: hr }, { extras: ['heartRate'] }))
    expect(withHr.ops.some(o => o.kind === 'polyline' && o.colour === '#f43f5e')).toBe(true)
    const noHr = layoutActivityCard(activityCardModel(RUN, { extras: ['heartRate'] }))
    expect(noHr.ops.some(o => o.kind === 'polyline')).toBe(false)
  })

  it('keeps a route inside its box, whatever its shape', () => {
    const route = [[0, 0], [0.01, 0.02], [0.005, 0.03]]
    const box = { x: 100, y: 200, w: 400, h: 300 }
    for (const [x, y] of fitRoute(route, box)) {
      expect(x).toBeGreaterThanOrEqual(box.x - 0.001)
      expect(x).toBeLessThanOrEqual(box.x + box.w + 0.001)
      expect(y).toBeGreaterThanOrEqual(box.y - 0.001)
      expect(y).toBeLessThanOrEqual(box.y + box.h + 0.001)
    }
    // A flat series still fills its box rather than dividing by zero.
    expect(fitSeries([100, 100, 100], box).every(([, y]) => Number.isFinite(y))).toBe(true)
  })
})

describe('painting', () => {
  it('turns the layout into calls on a context, in order', () => {
    const calls = []
    const ctx = {
      save: () => calls.push('save'), restore: () => calls.push('restore'),
      fillRect: (x, y, w, h) => calls.push(['fillRect', x, y, w, h]),
      fillText: (text, x, y) => calls.push(['fillText', text, x, y]),
      beginPath: () => calls.push('beginPath'), moveTo: () => {}, lineTo: () => {}, arcTo: () => {}, closePath: () => {},
      fill: () => calls.push('fill'), stroke: () => calls.push('stroke'),
    }
    const layout = layoutActivityCard(activityCardModel({ ...RUN, route: [[1, 1], [2, 2], [3, 2.5]] }, { layout: 'map' }))
    drawActivityCard(ctx, layout, { family: 'Inter' })
    expect(calls.filter(c => c === 'save').length).toBe(layout.ops.length)
    expect(calls.filter(c => Array.isArray(c) && c[0] === 'fillText').map(c => c[1])).toEqual(
      layout.ops.filter(o => o.kind === 'text').map(o => o.text),
    )
    expect(calls.filter(c => c === 'stroke').length).toBeGreaterThan(0)
  })

  it('measures a string generously, so a unit never lands on its number', () => {
    expect(estimateWidth('8.10', 100, '700')).toBeGreaterThan(200)
    expect(estimateWidth('8.10', 100, '700')).toBeGreaterThan(estimateWidth('8.10', 100, '400'))
  })
})

describe('nothing is drawn across the numbers', () => {
  const route = Array.from({ length: 60 }, (_, i) => [12.9 + i * 0.0002, 77.5 + Math.sin(i / 8) * 0.0035])
  const hr = Array.from({ length: 60 }, (_, i) => ({ bpm: 140 + (i % 7) }))
  const splits = [{ paceS: 300 }, { paceS: 288 }, { paceS: 310 }]
  const full = { ...RUN, route, hrStream: hr, splits }

  // The bottom of the numbers: the last label drawn for a stat.
  const statsBottom = (out, model) => {
    const labels = out.ops.filter(o => o.kind === 'text' && model.stats.some(s => s.label.toUpperCase() === o.text))
    return Math.max(...labels.map(o => o.y))
  }

  it('starts every line below the numbers, in every layout and for every extra', () => {
    for (const layout of LAYOUTS) {
      const model = activityCardModel(full, { layout, stats: ['distance', 'time', 'pace', 'elevation', 'hrAvg'], extras: ['route', 'heartRate', 'splits', 'date', 'logo'] })
      const out = layoutActivityCard(model)
      const bottom = statsBottom(out, model)
      const lines = out.ops.filter(o => o.kind === 'polyline' || o.kind === 'rect')
      for (const line of lines) {
        const top = line.kind === 'polyline' ? Math.min(...line.points.map(p => p[1])) : line.y
        // `map` puts the route above the numbers on purpose; everywhere else a line that is not
        // the route starts below them.
        if (layout === 'map' && line.kind === 'polyline' && top < out.height * 0.7) continue
        expect(top).toBeGreaterThan(bottom)
      }
    }
  })

  it('keeps the route when there is room for it, and drops it when there is not', () => {
    const roomy = activityCardModel(full, { layout: 'stack', stats: ['distance', 'time', 'pace'], extras: ['route', 'splits'] })
    expect(layoutActivityCard(roomy).ops.some(o => o.kind === 'polyline')).toBe(true)
    // Five stats plus a heart-rate line plus splits fill the card: the route goes, not the numbers.
    const full5 = activityCardModel(full, { layout: 'stack', stats: ['distance', 'time', 'pace', 'elevation', 'hrAvg'], extras: ['route', 'heartRate', 'splits'] })
    const out = layoutActivityCard(full5)
    expect(out.ops.some(o => o.kind === 'polyline' && o.colour === SPORT_COLOUR.run)).toBe(false)
    expect(out.ops.some(o => o.kind === 'polyline' && o.colour === '#f43f5e')).toBe(true)
    expect(out.ops.filter(o => o.kind === 'rect')).toHaveLength(3)
  })

  it('draws the route in the sport colour, and in ink when the card is white or black', () => {
    const sport = layoutActivityCard(activityCardModel(full, { layout: 'map', colour: 'sport' }))
    expect(sport.ops.find(o => o.kind === 'polyline').colour).toBe(SPORT_COLOUR.run)
    const white = layoutActivityCard(activityCardModel(full, { layout: 'map', colour: 'white' }))
    expect(white.ops.find(o => o.kind === 'polyline').colour).toBe('#ffffff')
    const black = layoutActivityCard(activityCardModel(full, { layout: 'map', colour: 'black' }))
    expect(black.ops.find(o => o.kind === 'polyline').colour).toBe('#0c0e12')
  })
})

describe('the two story designs', () => {
  const route = Array.from({ length: 40 }, (_, i) => [12.9 + i * 0.0003, 77.5 + Math.sin(i / 6) * 0.003])
  const model = activityCardModel({ ...RUN, route }, { stats: ['distance', 'time', 'pace', 'elevation', 'hrAvg'] })

  it('is a 1080x1920 story of its own, in FitShare\'s two designs', () => {
    for (const design of STORIES) {
      const out = layoutStory(model, { design })
      expect(out.width).toBe(1080)
      expect(out.height).toBe(1920)
      expect(out.ops[0].kind).toBe('background')
      expect(out.palette).toEqual(STORY_PALETTE[design])
    }
    // Night is dark with the sport's accent; the bib is a white plate on paper.
    expect(STORY_PALETTE.night.ink).toBe('#f7f9ff')
    expect(STORY_PALETTE.bib.bg).toBe('#f4f1ea')
    expect(layoutStory(model, { design: 'bib' }).ops.some(o => o.kind === 'panel' && o.colour === '#ffffff')).toBe(true)
  })

  it('keeps the title, the big number and the rows from landing on each other', () => {
    const night = layoutStory(model, { design: 'night' })
    const title = night.ops.find(o => o.kind === 'text' && o.text === model.title)
    const big = night.ops.find(o => o.kind === 'text' && o.text === '8.10' && o.size > 100)
    const label = night.ops.find(o => o.kind === 'text' && o.text === 'DISTANCE')
    const rule = night.ops.find(o => o.kind === 'rect')
    // Baselines, not boxes: the big number starts below the title, the rule sits under it, and the
    // label under the rule.
    expect(big.y - big.size).toBeGreaterThan(title.y)
    expect(rule.y).toBeGreaterThan(big.y)
    expect(label.y).toBeGreaterThan(rule.y)
    // Every row is on the card, and the date is below the last one.
    const rows = night.ops.filter(o => o.kind === 'text' && ['TIME', 'PACE', 'ELEVATION', 'AVG HR'].includes(o.text))
    expect(rows).toHaveLength(4)
    const date = night.ops.find(o => o.kind === 'text' && o.text === '2026-12-14')
    expect(date.y).toBeGreaterThan(Math.max(...rows.map(r => r.y)))
  })

  it('shows the same numbers as the card, so the stats are picked once', () => {
    const bib = layoutStory(model, { design: 'bib' })
    const texts = bib.ops.filter(o => o.kind === 'text').map(o => o.text)
    expect(texts).toEqual(expect.arrayContaining(['8.10', '42:00', '5:11', '96', '148']))
  })
})
