// Saved looks (#19): eight at most, the same name replacing itself, and nothing broken coming back.
import { describe, expect, it } from 'vitest'
import { LOOKS_MAX, cleanLook, readLooks, writeLooks, saveLook, removeLook } from './card-looks.js'

const store = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } }

describe('a saved look', () => {
  it('keeps a name and the options, and refuses a look with no name', () => {
    expect(cleanLook({ name: '  Race day ', options: { layout: 'map' } })).toMatchObject({ name: 'Race day', options: { layout: 'map' } })
    expect(cleanLook({ name: '   ' })).toBe(null)
    expect(cleanLook({ options: {} })).toBe(null)
    expect(cleanLook(null)).toBe(null)
  })

  it('cuts a very long name rather than refusing it', () => {
    expect(cleanLook({ name: 'x'.repeat(80) }).name).toHaveLength(40)
  })
})

describe('the history', () => {
  it('is newest first and never more than eight', () => {
    let looks = []
    for (let i = 0; i < 12; i++) looks = saveLook(looks, 'Look ' + i, { layout: 'stack' }, i)
    expect(looks).toHaveLength(LOOKS_MAX)
    expect(looks[0].name).toBe('Look 11')
    expect(looks.at(-1).name).toBe('Look 4')
  })

  it('replaces a look with the same name instead of adding a second one', () => {
    let looks = saveLook([], 'Race day', { colour: 'sport' })
    looks = saveLook(looks, 'Easy run', { colour: 'white' })
    looks = saveLook(looks, 'race day', { colour: 'black' })
    expect(looks).toHaveLength(2)
    expect(looks[0]).toMatchObject({ name: 'race day', options: { colour: 'black' } })
  })

  it('deletes one, and survives a storage that throws', () => {
    const looks = saveLook(saveLook([], 'A', {}), 'B', {})
    expect(removeLook(looks, 'A').map(l => l.name)).toEqual(['B'])
    const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full') } }
    expect(readLooks(broken)).toEqual([])
    expect(writeLooks(broken, looks)).toHaveLength(2)
  })

  it('round-trips through storage, dropping what is not a look', () => {
    const s = store()
    writeLooks(s, [{ name: 'A', options: { layout: 'row' } }, { nope: true }, null])
    expect(readLooks(s)).toEqual([{ name: 'A', options: { layout: 'row' }, at: 0 }])
  })
})
