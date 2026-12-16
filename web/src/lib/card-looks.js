// Saved looks for the share cards (#19): a setup kept under a name, applied to the next activity in
// one tap, the last eight kept, long-press to delete. FitShare's Looks row, and the reason a person
// does not rebuild the same card every run.
//
// Pure but for the storage it is handed, so the history can be tested without a browser.
export const LOOKS_MAX = 8
const KEY = 'og_card_looks'

/** A look as it is stored: a name and the options, nothing else. Anything unknown is dropped. */
export function cleanLook(look) {
  if (!look || typeof look.name !== 'string' || !look.name.trim()) return null
  const opts = look.options && typeof look.options === 'object' ? look.options : {}
  return { name: look.name.trim().slice(0, 40), options: { ...opts }, at: typeof look.at === 'number' ? look.at : 0 }
}

/** The stored history, newest first, at most LOOKS_MAX, with anything broken dropped. */
export function readLooks(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.map(cleanLook).filter(Boolean).slice(0, LOOKS_MAX)
  } catch (e) { return [] }
}

export function writeLooks(storage, looks) {
  const clean = (Array.isArray(looks) ? looks : []).map(cleanLook).filter(Boolean).slice(0, LOOKS_MAX)
  try { storage?.setItem(KEY, JSON.stringify(clean)) } catch (e) { /* no storage: not remembered */ }
  return clean
}

/**
 * Save a setup under a name. The same name replaces what was there and moves to the front, so
 * "Race day" is one look that keeps improving rather than eight of them.
 */
export function saveLook(looks, name, options, at = 0) {
  const clean = cleanLook({ name, options, at })
  if (!clean) return Array.isArray(looks) ? looks.slice(0, LOOKS_MAX) : []
  const rest = (Array.isArray(looks) ? looks : []).filter(l => l.name.toLowerCase() !== clean.name.toLowerCase())
  return [clean, ...rest].slice(0, LOOKS_MAX)
}

export function removeLook(looks, name) {
  return (Array.isArray(looks) ? looks : []).filter(l => l.name !== name)
}
