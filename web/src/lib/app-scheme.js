// The URL scheme this copy of the app answers (#19 handoff, Android v2.14).
//
// One scheme used to serve everything: `opengym://` on the phone, which belonged to upstream. Then
// the fork answered `fitnessunified://`, and from Android v2.14 the three tiers are three separate
// apps, each with its own scheme so a sign-in return cannot land in the wrong one or make Android
// ask which app to open: `fitnessunified-lite://`, `fitnessunified-plus://`, `fitnessunified-pro://`.
//
// Android reports its own through the Channel plugin (ChannelPlugin.java, BuildConfig.APP_SCHEME).
// An APK from before v2.14 does not answer at all, and answers `fitnessunified`. iPhone and the
// browser keep `opengym`, which is what Info.plist registers.
import { MOBILE } from './mobile.js'

export const LEGACY_SCHEME = 'opengym'
export const BASE_SCHEME = 'fitnessunified'
export const TIERS = ['lite', 'plus', 'pro']
const KNOWN = new RegExp(`^(${LEGACY_SCHEME}|${BASE_SCHEME}(?:-(?:${TIERS.join('|')}))?)$`, 'i')
// The scheme the phone reports has to be one of the fork's own: upstream's `opengym` is not a
// scheme this build answers, so a phone reporting it gets the plain fallback instead.
const OWN = new RegExp(`^${BASE_SCHEME}(?:-(?:${TIERS.join('|')}))?$`, 'i')

/** Whether a scheme is one this app can be reached on. */
export const knownScheme = scheme => typeof scheme === 'string' && KNOWN.test(scheme)

/**
 * What the Channel plugin said, as a scheme. Kept separate from the plugin call so it can be tested
 * without a phone: `appScheme` wins, then `tier`, then the pre-v2.14 answer.
 */
export function schemeFromInfo(info) {
  if (typeof info?.appScheme === 'string' && OWN.test(info.appScheme)) return info.appScheme.toLowerCase()
  const tier = typeof info?.tier === 'string' ? info.tier.toLowerCase() : ''
  if (TIERS.includes(tier)) return `${BASE_SCHEME}-${tier}`
  return BASE_SCHEME
}

let pending = null

/** The scheme this app answers, as a promise, resolved once per run. */
export function appScheme() {
  return pending || (pending = resolve().catch(() => LEGACY_SCHEME))
}

async function resolve() {
  if (!MOBILE) return LEGACY_SCHEME
  const { Capacitor, registerPlugin } = await import('@capacitor/core')
  if (Capacitor.getPlatform() !== 'android') return LEGACY_SCHEME
  try {
    const info = await registerPlugin('Channel').get()
    return schemeFromInfo(info)
  } catch {
    // An APK from before the Channel plugin: it is a sideloaded one, and it answers `fitnessunified`.
    return BASE_SCHEME
  }
}

/** `scheme://path`, with the slashes in the right place whatever the caller passes. */
export const schemeLink = (scheme, path = '') => `${scheme}://${String(path).replace(/^\/+/, '')}`

/** A link into this app, on the scheme it answers. */
export async function appLink(path = '') {
  return schemeLink(await appScheme(), path)
}

/** Tests: forget what was resolved. */
export function resetAppScheme() { pending = null }
