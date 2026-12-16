// Screenshot harness: renders the built app in Chrome at two sizes and saves PNGs.
//   node shoot.mjs <baseURL> <outDir> <tag>
// Phone 393x852 @3x (iPhone-class), Mac 1280x832 @2x (a Mac window on a Retina display).
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const require = createRequire(new URL('../../package.json', import.meta.url))
const { chromium } = require('playwright')

const base = process.argv[2] || 'http://127.0.0.1:4173'
const outDir = process.argv[3] || '/downloads/fitness-unified-v2/shots'
const tag = process.argv[4] || 'shot'
const path = process.argv[5] || '/home'
await mkdir(outDir, { recursive: true })

// Two review sizes: a phone viewport (402x874) and a desktop one (1512x993).
const sizes = [
  { name: 'phone', width: 402, height: 874, dsf: 2 },
  { name: 'mac', width: 1512, height: 993, dsf: 2 },
]

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--hide-scrollbars', '--disable-lcd-text'],
})

for (const s of sizes) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height },
    deviceScaleFactor: s.dsf,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  page.on('console', m => { if (m.type() === 'error') console.log('[console]', s.name, m.text().slice(0, 200)) })
  await page.goto(base + (path.startsWith('click:') ? '/home' : path), { waitUntil: 'networkidle' })
  if (path.startsWith('click:')) {
    // A deep link into a guest demo redirects to Home, so reach a screen the way a
    // person does: tap its tab.
    await page.waitForTimeout(1200)
    await page.click(path.slice(6))
    await page.waitForTimeout(1600)
  }
  // Demo builds seed on first boot; give the charts and media a beat to settle.
  await page.waitForTimeout(2500)
  // Any first-run sheet or tour: close it so the screen itself is what gets compared.
  for (let i = 0; i < 4; i++) {
    const closed = await page.evaluate(() => {
      const cands = Array.from(document.querySelectorAll('button, [role="button"]'))
        .filter(el => {
          const t = (el.textContent || '').trim().toLowerCase()
          const label = (el.getAttribute('aria-label') || '').toLowerCase()
          return ['got it', 'continue', 'done', 'close', 'skip', 'not now', 'later', 'start', 'save'].includes(t) ||
            ['close', 'dismiss'].includes(label)
        })
        .filter(el => el.offsetParent !== null)
      const sheet = document.querySelector('[role="dialog"], .sheet, .overlay')
      if (!sheet || !cands.length) return false
      cands[0].click()
      return true
    })
    if (!closed) break
    await page.waitForTimeout(600)
  }
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(outDir, `${tag}-${s.name}.png`) })
  await page.screenshot({ path: join(outDir, `${tag}-${s.name}-full.png`), fullPage: true })
  // Scrolled: the large title has folded into the glass bar, which is the state the
  // chrome has to hold up on every screen.
  await page.evaluate(() => window.scrollTo(0, 420))
  await page.waitForTimeout(700)
  await page.screenshot({ path: join(outDir, `${tag}-${s.name}-scrolled.png`) })
  // The same screen in the light appearance: the palette is two sets of tokens and
  // both have to hold up, not just the dark one.
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(outDir, `${tag}-${s.name}-light.png`) })
  console.log('saved', `${tag}-${s.name}.png`)
  await ctx.close()
}

await browser.close()
