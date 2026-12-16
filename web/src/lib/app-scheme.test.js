// The per-tier scheme (#19): the phone tells the app which one it answers, and nothing builds a
// link on a scheme that belongs to another app or to upstream.
import { describe, expect, it } from 'vitest'
import { LEGACY_SCHEME, BASE_SCHEME, knownScheme, schemeFromInfo, schemeLink, appScheme, resetAppScheme } from './app-scheme.js'

describe('schemeFromInfo', () => {
  it('takes the scheme the phone reports', () => {
    expect(schemeFromInfo({ appScheme: 'fitnessunified-pro', tier: 'pro' })).toBe('fitnessunified-pro')
    expect(schemeFromInfo({ appScheme: 'FitnessUnified-Lite' })).toBe('fitnessunified-lite')
  })

  it('falls back to the tier when only that is reported', () => {
    expect(schemeFromInfo({ tier: 'plus' })).toBe('fitnessunified-plus')
    expect(schemeFromInfo({ tier: 'pro' })).toBe('fitnessunified-pro')
  })

  it('answers the plain scheme for an APK from before the tiers, and refuses a scheme it does not know', () => {
    expect(schemeFromInfo({ channel: 'sideload' })).toBe(BASE_SCHEME)
    expect(schemeFromInfo(undefined)).toBe(BASE_SCHEME)
    // A phone that reports some other app's scheme does not get to choose where our links go.
    expect(schemeFromInfo({ appScheme: 'opengym' })).toBe(BASE_SCHEME)
    expect(schemeFromInfo({ appScheme: 'evil://' })).toBe(BASE_SCHEME)
    expect(schemeFromInfo({ tier: 'ultra' })).toBe(BASE_SCHEME)
  })
})

describe('the schemes it accepts', () => {
  it('knows upstream\'s, the fork\'s, and one per tier, and nothing else', () => {
    for (const s of ['opengym', 'fitnessunified', 'fitnessunified-lite', 'fitnessunified-plus', 'fitnessunified-pro']) expect(knownScheme(s)).toBe(true)
    for (const s of ['fitnessunified-ultra', 'opengym-lite', 'https', '', null, undefined]) expect(knownScheme(s)).toBe(false)
  })

  it('builds a link without doubling or losing a slash', () => {
    expect(schemeLink('fitnessunified-lite', 'oidc')).toBe('fitnessunified-lite://oidc')
    expect(schemeLink('fitnessunified-lite', '/oidc')).toBe('fitnessunified-lite://oidc')
    expect(schemeLink('opengym', 'start?r=a,b')).toBe('opengym://start?r=a,b')
  })
})

describe('in a browser', () => {
  it('is upstream\'s scheme, so the same code runs everywhere', async () => {
    resetAppScheme()
    expect(await appScheme()).toBe(LEGACY_SCHEME)
  })
})
