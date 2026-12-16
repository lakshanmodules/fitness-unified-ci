#!/usr/bin/env node
/* Does the build actually have the media the manifest promises for this tier?
 *
 * The apk job unpacks two tarballs into dist/exercise-media and then runs openGym's
 * check-app-media.mjs, which compares the bundle against the folder. This checks the other side:
 * the manifest against the folder, so a short or stale tarball fails the build with the count and
 * the first few names, instead of shipping an app whose exercises are blank.
 *
 * Usage: node scripts/check-media-manifest.mjs --manifest media/manifest.json --dir web/dist --tier pro
 */
import { readFileSync, existsSync } from 'node:fs'
import { basename, join } from 'node:path'

const args = process.argv.slice(2)
const arg = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback }
const manifestPath = arg('--manifest', 'media/manifest.json')
const dir = arg('--dir', 'web/dist')
const tier = arg('--tier', '')
if (!tier) { console.error('usage: check-media-manifest.mjs --manifest FILE --dir DIR --tier lite|plus|pro'); process.exit(2) }
if (!existsSync(manifestPath)) { console.error(`✗ ${manifestPath} is missing: the media manifest has to be in the repository`); process.exit(1) }

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const ids = Object.keys(manifest.exercises || {})
if (!ids.length) { console.error(`✗ ${manifestPath}: no exercises`); process.exit(1) }
if (manifest.counts?.exercises && manifest.counts.exercises !== ids.length) {
  console.error(`✗ ${manifestPath}: counts.exercises says ${manifest.counts.exercises}, the file lists ${ids.length}`)
  process.exit(1)
}

const missingStill = []
const missingClip = []
for (const id of ids) {
  const e = manifest.exercises[id]
  // The manifest records the repository's own layout (`still/<id>.webp`, `clip/<tier>/<id>.webp`);
  // the built app keeps both folders flat (`exercise-media/still`, `exercise-media/clip`), so the
  // check is by file name, which is what the app asks for.
  const still = e.still || `still/${id}.webp`
  if (!existsSync(join(dir, 'exercise-media', 'still', basename(still)))) missingStill.push(id)
  const clip = e.clip?.[tier]
  if (!clip) missingClip.push(`${id} (no ${tier} entry in the manifest)`)
  else if (!existsSync(join(dir, 'exercise-media', 'clip', basename(clip)))) missingClip.push(`${id} (${clip})`)
}
const sample = list => list.slice(0, 5).join(', ') + (list.length > 5 ? ` and ${list.length - 5} more` : '')
if (missingStill.length || missingClip.length) {
  if (missingStill.length) console.error(`✗ ${dir}/exercise-media: ${missingStill.length} of ${ids.length} stills the manifest names are missing: ${sample(missingStill)}`)
  if (missingClip.length) console.error(`✗ ${dir}/exercise-media: ${missingClip.length} of ${ids.length} ${tier} clips the manifest names are missing: ${sample(missingClip)}`)
  process.exit(1)
}
console.log(`media manifest OK: all ${ids.length} exercises have a still and a ${tier} clip in ${dir}`)
