# V2 — the Apple design language

This is the note the rework is judged against: what Apple actually specifies, what
this project decided on top of that, and what is still unconfirmed.

## What is being targeted

**iOS 27 and macOS 27 ("Golden Gate")**, both released on 14 September 2026, which
carry the Liquid Glass design language Apple introduced in iOS 26 and macOS 26
("Tahoe") with the 27 refinements:

- a user-controlled **Liquid Glass tint**, a slider from ultra-clear to fully tinted;
- app icons redrawn with more glass layers, sharper and more defined;
- on the Mac: one **uniform toolbar**, **edge-to-edge sidebars** with coloured
  sidebar icons, and a single **tighter window corner radius** (the very round
  corners of Tahoe are gone), plus a darker edge and brighter highlight for depth.

Sources: Apple's HIG (Materials, Color, Typography, Layout, Tab bars, Toolbars,
Sidebars), Apple's WWDC26 press release of 8 June 2026, and Apple's
"Adopting Liquid Glass" technology overview.

## What is documented, and what this project took from it

| Apple says | Where it lands here |
| --- | --- |
| Liquid Glass is a **functional layer** for controls and navigation that floats above content, and is **never used in the content layer** | `.ax-nav-bg`, the tab bar, the Mac sidebar and toolbar are glass. Cards, rows and lists are plain surfaces (`--surface`), never glass |
| Two variants: **regular** (blurs and adjusts luminosity, most components) and **clear** (highly translucent, for controls over media), with a 35% dark dim behind clear glass over a bright background | `--ax-bar-fill` at 90% for bars that carry text; `.ax-glass-clear` for controls over photos and maps, with `--ax-scrim` |
| Three shape types: fixed radius, **capsule** (radius = half the height), and **concentric** (parent radius minus padding) | `--ax-r-xl/lg/md`, `--ax-r-capsule`, and `--ax-r-inner` = card radius minus card padding, so a row inside a card shares its centre |
| Type: use the **system font**; iOS default 17 pt, minimum 11 pt; macOS 13 pt, minimum 10 pt; avoid light weights; hierarchy through weight, size and colour | `--ax-*` text styles mirror the system scale and step down to macOS sizes at ≥1024 px. No font is bundled: SF is not redistributable, and on Android the platform font is the right one |
| **Scroll edge effects** replace hard dividers: soft by default on iOS, hard on macOS; one per edge, never stacked | `.ax-nav::after` fades and blurs the content under the bar instead of drawing a rule |
| Tab bars are for **navigation, not actions**; labels; filled symbols; don't hide or disable items | The five existing destinations are kept, with labels and filled glyphs; Start stays the bar's one action, as it already was |
| Toolbars: title, navigation, actions; reduce custom backgrounds; let the system move items to overflow | The Mac toolbar carries the section title and the Start action on glass, with no drawn border |
| Sidebars: leading edge, extend content beneath, familiar symbols, hideable | The Mac sidebar is fixed, full height, with a coloured glyph per section and Settings at its foot |
| Colour: system colours adapt to light, dark and **Increase Contrast**; don't use one colour for two meanings | The user's accent stays the single tint, used at a fixed strength per role; `prefers-contrast: more` raises the glass tint and the edges |

## What is judgement, not specification

- **Mapping an iOS pattern onto a web app.** Apple's guidance is written for
  native apps. A React app in a browser has no `UIVisualEffectView`, so glass is
  `backdrop-filter` plus a tint, and the "reduce transparency" setting has no web
  equivalent — `prefers-contrast` stands in.
- **Keeping the user's accent.** Apple's default is blue; this app lets the owner
  pick an accent, and the accent is treated as the system tint rather than being
  replaced. A lime accent with black labels is not something Apple ships, but it is
  the user's choice and the hierarchy rules are Apple's.
- **Where the Mac layout changes structure.** Hiding the phone's bottom tab bar on
  a wide window and putting the same destinations in a sidebar is a macOS pattern,
  but it is a structural choice, not a quoted rule. The Start action moves into the
  toolbar so it is not lost with the bar.
- **The desktop type scale.** macOS runs the same text styles at 13 pt rather than
  17. Applying that to a web page at ≥1024 px is a judgement about where "Mac" begins.
- **Card radius 26 px on the phone, 20 px on the Mac.** The HIG gives the geometry
  rule (concentricity), not the number.

## What could not be confirmed

- **Apple's own UI kit files.** The request names the "iOS 26/27 and macOS 26/27 UI
  kits". Those are Figma/Sketch design resources behind an Apple Developer download;
  nothing in them was read for this work. Everything here comes from the HIG text
  and Apple's published descriptions of 27.
- **No Apple hardware was available**, so SF and the real Liquid Glass rendering
  were not seen on a device. Screenshots in `docs/v2/screenshots/` were rendered in
  Chrome on Linux, where the system font falls back to a non-Apple face; on an
  iPhone or a Mac the same CSS resolves to SF.
- **The HIG itself is still the iOS 26 edition** in the sections read here; Apple
  described the 27 changes in prose (press release, platform overview) rather than
  in updated HIG pages. Where 26 and 27 differ, the 27 description wins.
- **Android**: the app is a WebView around this same front end, so the rework
  reaches it, but nothing has been run on a device.

## Where the code lives

- `web/src/apple/tokens.css` — the language: faces, text styles, geometry,
  materials, depth, motion, chrome metrics. Namespaced `--ax-*` so it sits beside
  openGym's own tokens without either reaching into the other.
- `web/src/apple/system.css` — the components: materials, the iOS nav bar with its
  collapsing large title, grouped cards, capsule controls, the floating tab bar, and
  the macOS sidebar and toolbar.
- `web/src/components/apple/GlassHeader.jsx` — the collapsing title.
- `web/src/components/apple/AppChrome.jsx` — the Mac sidebar and toolbar.

Home's content is scoped to `.ax-home` so the screens that have not had their turn
yet keep their current presentation. The chrome is app-wide, because it is the same
on every screen.
