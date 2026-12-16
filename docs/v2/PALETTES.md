# V2 palettes: three choices, held for the owner

Not a decision. Three complete palettes, rendered on the same screen at the same size so
the choice can be made from pictures. The neutral surfaces and the text colours are
identical in all three; only the accent moves.

Every value here is our own, chosen and then contrast-checked. Nothing is copied from
Apple's design-resource files, which are licensed for mock-ups of Apple-platform apps
only; the accent rule (a tint, never a surface) comes from the HIG's colour guidance.

**What does not change:** the accent is a tint. It appears as the primary action's fill,
the selected tab, one glyph per row, and status. It is never a card fill and never
carries body text. The three strengths are the ones the design system sets: **100%** for
a filled control, **20%** for a tinted one, **100%** for a glyph.

## Neutrals (the same in all three palettes)

| Role | Dark | Light |
| --- | --- | --- |
| Page | `#000000` | `#F2F2F7` |
| Card | `#1C1C1E` | `#FFFFFF` |
| Raised (bar, sheet) | `#2C2C2E` | `#FFFFFF` |
| Separator | `rgba(255,255,255,0.12)` | `rgba(0,0,0,0.12)` |
| Separator, opaque | `#38383A` | `#C6C6C8` |
| Control fill | `rgba(120,120,128,0.36)` | `rgba(120,120,120,0.20)` |

Text: `#FFFFFF` / `#000000` primary, `rgba(235,235,245,0.6)` / `rgba(60,60,67,0.6)`
secondary, `0.3` tertiary, `0.16` / `0.18` quaternary.

## A. Blue

The most native reading: it is the colour a system app would use, and nothing else in
the app has to move out of its way.

| Token | Dark | Light |
| --- | --- | --- |
| Accent, fill (100%) | `#0091FF` | `#0088FF` |
| Accent, tint (20%) | `rgba(0,145,255,0.20)` | `rgba(0,136,255,0.20)` |
| Accent, glyph (100%) | `#0091FF` | `#0088FF`, darkened for text (see contrast) |
| Label on the fill | `#FFFFFF` | `#FFFFFF` |
| Pressed | accent mixed 82% toward black | same |

Contrast: `#0091FF` on the page 6.49:1, on a card 5.26:1, white on the fill 3.23:1
(fine for a 17 px semibold button label, below 4.5:1 for small body text). In light
mode `#0088FF` as text is 3.15:1 on the page, so light-mode accent **text** needs a
darkened ink; the app already has that token (`--acc-ink`).

## B. Indigo

Distinct from blue and from V1's green, still calm, and it reads as a deliberate choice
rather than a default.

| Token | Dark | Light |
| --- | --- | --- |
| Accent, fill (100%) | `#6D7CFF` | `#6155F5` |
| Accent, tint (20%) | `rgba(109,124,255,0.20)` | `rgba(97,85,245,0.20)` |
| Accent, glyph (100%) | `#6D7CFF` | `#6155F5` |
| Label on the fill | `#FFFFFF` | `#FFFFFF` |
| Pressed | accent mixed 82% toward black | same |

Contrast: `#6D7CFF` on the page 5.98:1, on a card 4.84:1, white on the fill 3.51:1.
Light mode is the strongest of the three as text: `#6155F5` is 4.56:1 on the page and
5.09:1 on white, so it needs no darkened ink.

## C. Amber

The most distinctive, and the one with a real conflict.

| Token | Dark | Light |
| --- | --- | --- |
| Accent, fill (100%) | `#FF9230` | `#FF8D28` |
| Accent, tint (20%) | `rgba(255,146,48,0.20)` | `rgba(255,141,40,0.20)` |
| Accent, glyph (100%) | `#FF9230` | `#FF8D28` |
| Label on the fill | `#000000` | `#000000` |
| Pressed | accent mixed 82% toward black | same |

Contrast: excellent in dark. `#FF9230` is 9.41:1 on the page and 7.62:1 on a card, and
black on the fill is 9.41:1 (white on it is 2.23:1, so the label must be black). In
light mode `#FF8D28` as text is 2.07:1 on the page and 2.31:1 on white: unusable as
text, so a light-mode amber accent needs a darkened ink for anything that is not a fill.

**The conflict.** Orange is already the app's warning colour: the challenge progress
bars, the nudge, the in-progress tag and the overreaching heart rate all use it. If
amber becomes the accent, then "this is interactive" and "this needs attention" are the
same hue, which breaks the rule that one colour means one thing. Three ways out, if he
picks it:

1. Move warnings to yellow (`#FFD600` dark, `#FFCC00` light), so amber stays
   exclusively interactive.
2. Move warnings to red (`#FF4245`), the strictest reading.
3. Accept the overlap and let shape and position tell a button from a warning.

## The renders

Same screen, same viewport, same content; only the accent differs. Each is the page
itself at 402 × 874, with no device frame.

- `docs/v2/screenshots/palette-blue.png`
- `docs/v2/screenshots/palette-indigo.png`
- `docs/v2/screenshots/palette-amber.png`

Rendered by `web/scripts/screenshots/palette.mjs`, which applies the accent through the
app's own tokens (`--acc`, `--acc-2`, `--acc-soft`, `--acc-ink`, `--on-acc`), so these
are the real screen and not a mock. All three are dark mode, the app's default; light
mode values are in the tables above and a light render follows the pick.
