// Render one screen in a given accent, at the phone review size.
//
//   node palette.mjs <baseURL> <outDir> <accentKey> [path]
//
// The palette values are the ones in docs/v2/PALETTES.md. The accent is applied the way
// the app already applies it, through its tokens, so what you see is the real screen and
// not a mock: --acc (the tint), --acc-2 (its pressed state), --acc-soft (the ~20% tint),
// --acc-ink (the glyph/label colour on a surface) and --on-acc (the label on a fill).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright')

// Our own three candidates, picked for this app rather than copied from anywhere: each is a
// saturated hue that holds up as a 20% tint on a dark surface and takes a legible label when
// filled. See docs/v2/PALETTES.md for the reasoning behind each.
const PALETTES = {
  blue:   { dark: '#0091FF', light: '#0088FF', on: '#FFFFFF', name: 'Blue' },
  indigo: { dark: '#6D7CFF', light: '#6155F5', on: '#FFFFFF', name: 'Indigo' },
  amber:  { dark: '#FF9230', light: '#FF8D28', on: '#000000', name: 'Amber' },
}

const [base, outDir, key, path = '/home'] = process.argv.slice(2)
const p = PALETTES[key]
if (!p) { console.error('unknown palette ' + key + '; known: ' + Object.keys(PALETTES).join(', ')); process.exit(2) }
mkdirSync(outDir, { recursive: true })

const W = 402, H = 874
// The app's own accent rules are written as :root[data-accent="..."], so the override
// has to match that specificity and come later, or the lime wins.
const css = `
  html[data-accent], :root[data-accent] {
    --acc: ${p.dark};
    --acc-2: color-mix(in srgb, ${p.dark} 82%, #000);
    --acc-soft: color-mix(in srgb, ${p.dark} 20%, transparent);
    --acc-ink: ${p.dark};
    --on-acc: ${p.on};
  }
  html[data-accent][data-theme="light"], :root[data-accent][data-theme="light"] {
    --acc: ${p.light};
    --acc-2: color-mix(in srgb, ${p.light} 82%, #000);
    --acc-soft: color-mix(in srgb, ${p.light} 20%, transparent);
    --acc-ink: color-mix(in srgb, ${p.light} 78%, #000);
    --on-acc: ${p.on};
  }
`

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--force-color-profile=srgb', '--hide-scrollbars'] })
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' })
const page = await ctx.newPage()
await page.goto(base + path, { waitUntil: 'networkidle' })
await page.waitForTimeout(1800)
await page.addStyleTag({ content: css })
await page.waitForTimeout(700)
const out = join(outDir, `palette-${key}-screen.png`)
await page.screenshot({ path: out })
await browser.close()
console.log('rendered', out)
