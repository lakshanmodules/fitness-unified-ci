# V2 design system

**Status: draft for the owner's review, before any more screens are built.**

This is the document the screens are built against. Its job is to stop the next
screen drifting back to V1. Every rule below is either (a) quoted or measured from
an Apple document, or (b) marked as a decision, with the reason. If a rule cannot
be traced, it does not go in.

The Home screen that exists in this branch is a first pass, built by restyling
openGym's own card stack. Judge it as a probe, not as the pattern: the structure
below replaces it.

---

## 1. Sources

| Source | What it settles |
| --- | --- |
| Human Interface Guidelines: **Materials** | Liquid Glass as a functional layer; regular vs clear; the 35% dim; standard materials in the content layer |
| HIG: **Color** | System colours adapt across light, dark and Increase Contrast; don't use one colour for two meanings; supply all three variants for custom colours |
| HIG: **Typography** | System font; iOS 17 pt default / 11 pt minimum; macOS 13 pt / 10 pt; avoid light weights; hierarchy by weight, size and colour; minimise typefaces |
| HIG: **Layout** | Visual hierarchy, alignment and indentation, grouping, progressive disclosure, controls differentiated from content by the glass layer and scroll edge effects |
| HIG: **Tab bars** | Navigation only, never actions; labels; filled symbols; don't hide or disable items; avoid overflow; a tab bar can adapt to a sidebar |
| HIG: **Toolbars** | Title, navigation, actions; group by function and frequency; don't draw your own backgrounds; the system adds overflow |
| HIG: **Sidebars** | Leading edge; content extends beneath; familiar symbols; disclosure for depth; hideable |
| Apple, WWDC26 press release (8 Jun 2026) | What 27 changes: the Liquid Glass tint slider, redrawn icons, uniform Mac toolbars, edge-to-edge sidebars with coloured icons, one tighter window radius, darker edge and brighter highlight |
| Apple, "Adopting Liquid Glass" overview | The adoption order: materials and controls first, then navigation and layout, then windows, modals and toolbars |

Not available to this work, and therefore not claimed: Apple's iOS 26/27 and macOS
26/27 **UI kit files** (design resources behind a developer download), the HIG pages
updated for 27 (the pages read are the 26 edition; the 27 changes come from Apple's
prose), and any Apple hardware to check SF and the real glass on.

---

## 2. Principles

1. **Content is the interface.** The functional layer (bars, sidebars, toolbars,
   floating controls) floats above the content and never competes with it. Glass is
   never used in the content layer.
2. **One hierarchy per screen.** A screen has one title, one primary action, and
   everything else is grouped under it. If two things compete for the same weight,
   one of them is on the wrong screen.
3. **Structure over decoration.** Grouping, alignment and spacing carry meaning;
   borders, shadows and fills are the last resort, not the first.
4. **Familiar, then expressive.** Standard components first, custom only where the
   content demands it, and then in the system's rhythm.
5. **The platform is not one platform.** iPhone is narrow and vertical; the Mac is a
   wide canvas. The same anatomy adapts; the chrome does not get copied across.

---

## 3. Navigation

### iPhone: a tab bar of four destinations plus Search

iOS 27 keeps the tab bar as the top-level navigation and puts **Search in the bar as
a destination of its own**. Actions never live in the tab bar.

| Tab | What it is | Absorbs from V1 |
| --- | --- | --- |
| **Today** | What to do now, the week at a glance, the streak, check-in | Home |
| **Train** | The plan: routines, programmes, the workout screen, session history | Plan, RoutineEdit, Programmes, Workout, Record |
| **Progress** | What the training produced: activities, stats, body, goals, gear, health, journal | Stats, Activities, ActivityDetail, Measurements, ProgressPhotos, Goals, Gear, Health, Journal, Muscles (as a lens on Stats) |
| **Library** | The exercise catalogue and the body map | Library, Muscles |
| **Search** | One field over exercises, routines, activities and notes | (new; the app has no global search today) |

**Not in the bar:** Settings and the account move to a trailing control in the nav
bar on Today, the way a system app puts the profile there. The Coach, Community,
Trainer, Admin, API tokens and Integrations are **pushed pages** from where they
belong (Coach from Today, Community and Trainer from Progress, Admin from Settings),
not tabs.

**Start is not a tab.** In V1 the centre of the bar is the Start action. Apple's rule
is explicit that a tab bar is for navigation, not actions, so Start becomes the one
primary action of the Train tab and a prominent control in the Today screen's own
toolbar. The long press that opens the workout picker moves with it.

### Mac and iPad: a sidebar, not a bar

At 1024 pt and wider the tab bar becomes a **sidebar**: edge-to-edge, leading side,
content extending beneath it, one coloured glyph per destination, Settings at the
foot, hideable. The window gets **one uniform toolbar** across the top carrying the
section title, the primary action, and a search field. This is what 27 specifies for
the Mac; it is not a wider phone bar.

### Depth

Sheets for tasks that interrupt (log a weigh-in, finish a workout). Popovers and
menus for choices attached to a control. Pushed pages for depth within a section.
Full-screen presentation only for the workout itself, which is a task with its own
clock.

---

## 4. Type

The system font, and only the system font. No bundled face: SF is not
redistributable and on Android the platform font is the correct one. Sizes are Apple's
text styles, in points at the default Dynamic Type size.

| Style | iPhone | Mac | Weight | Tracking | Used for |
| --- | --- | --- | --- | --- | --- |
| Large title | 34 | 26 | 700 | −0.024 em | The one title at the top of a tab |
| Title 1 | 28 | 22 | 700 | −0.021 em | A pushed page's title |
| Title 2 | 22 | 17 | 600 | −0.018 em | Section headers inside a screen |
| Title 3 | 20 | 15 | 600 | −0.015 em | Card headings |
| Headline | 17 | 13 | 600 | −0.011 em | Row titles that must stand out |
| Body | 17 | 13 | 400 | −0.011 em | Everything readable |
| Callout | 16 | 13 | 400 | −0.009 em | Secondary numbers |
| Subhead | 15 | 12 | 400 | −0.007 em | Supporting lines |
| Footnote | 13 | 11 | 400 | −0.003 em | Metadata, timestamps |
| Caption 1 | 12 | 11 | 400 | 0 | Dense labels |
| Caption 2 | 11 | 10 | 500 | +0.006 em | Tab labels, the smallest text allowed |

Rules: never below 11 pt on iPhone or 10 pt on the Mac. No weight below 400 except a
deliberate display use. One typeface. Numbers that sit in columns are tabular.
Tracking tightens as size grows, as SF Display does.

---

## 5. Colour

- **System colours only, with three variants each**: light, dark, Increase Contrast.
  The app already carries Apple's dark system palette; V2 uses the semantic names
  (`label`, `secondaryLabel`, `separator`, `systemGroupedBackground`, `secondarySystemGroupedBackground`), not hex values scattered through the CSS.
- **The accent is a tint, not a surface.** It appears on: the primary action, the
  selected tab, one icon per card, and status. It never fills a whole card and never
  carries body text. The owner's accent choice stays; it is used the way Apple uses
  its system tint, at fixed strengths (100% for a filled control, 20% for a tinted
  one, 100% for a glyph).
- **One colour, one meaning.** Green is "done", orange is "attention", red is
  "destructive or overreaching". The accent is "interactive".
- **Charts** get their own ramp, distinguishable in all three appearances, and never
  the accent, so a series cannot be confused with a control.

---

## 6. Materials

| Layer | Material | Where |
| --- | --- | --- |
| Functional | **Regular glass** (blur + luminosity adjustment, `--ax-bar-fill` at ~90% over dark content) | Navigation bar, tab bar, sidebar, toolbar, the workout's floating timer |
| Functional | **Clear glass** (highly translucent) with a 35% dim behind it | Controls over photos, maps and video only |
| Content | **Standard surface**, one step off the page | Cards, grouped rows, sheets |
| Edge | **Scroll edge effect**, soft on iPhone and hard on the Mac, one per edge | Where content meets a bar |

Glass is a real layer above the page, not a translucent colour: a backdrop filter
inside an isolated stacking context samples nothing, which is the bug the first pass
had to fix.

---

## 7. Shape, spacing and layout

- **Concentric geometry.** Three shape types: fixed radius, capsule (radius = half
  the height), and concentric (parent radius minus the padding). A row inside a card
  always uses the concentric radius so the two curves share a centre.
- **Capsules** for touch controls on iPhone. On the Mac, controls at small and medium
  size stay rounded rectangles; only large and extra-large controls are capsules.
- **Spacing** on a 4 pt grid: 4, 8, 12, 16, 20, 24, 32, 44. Content margins 16 pt on
  iPhone, 20 pt in a Mac window.
- **Measure.** One column on iPhone; a Mac window's content column is capped (860 pt
  in this system) and centres, with the sidebar fixed. Lists may use two columns
  where the content is homogeneous, never for prose.
- **Touch targets** are 44×44 pt minimum, always, whatever the glyph is.
- **Safe areas** are respected at the top and bottom; a floating bar adds its own
  inset to the scrolling content equal to its height plus its margin.

---

## 8. Component set

Navigation: nav bar (transparent at rest, glass on scroll, with a collapsing large
title), tab bar (floating capsule of glass), sidebar, toolbar, search field.

Containers: grouped card, inset grouped list, row (leading glyph, title, subtitle,
trailing accessory), section header/footer, disclosure group, sheet, popover, menu.

Controls: filled button, tinted button, plain button, glass button, switch,
segmented control, stepper, slider, picker, date field, text field, search field.

Data: value + caption pair, progress bar, progress ring, sparkline, chart frame with
its own legend and axis treatment, badge/tag, empty state, loading placeholder.

Domain components (the app's own, in the system's clothes): workout card, set row,
rest timer, body map, activity row with its map thumbnail, streak flame.

Every component is defined once in `web/src/apple/` and used everywhere. A screen does
not invent a local variant; if it needs one, the component set changes first.

---

## 9. Motion

- Springs, not linear eases: `cubic-bezier(.32,.72,0,1)`, 150 ms for a press, 260 ms
  for a bar or a sheet, 420 ms for a large transition.
- A press scales to 97%; nothing bounces for decoration.
- The large title collapses into the bar over 44 pt of scroll.
- Sheets come from their source where one exists, as the HIG describes for the action
  sheet in 26.
- `prefers-reduced-motion` removes every transition and keeps the state change.

---

## 10. Accessibility

Contrast checked in all three appearances; Increase Contrast raises glass opacity and
edge weight; Reduce Transparency replaces glass with a solid surface; Reduce Motion as
above; Dynamic Type honoured by the text styles rather than fixed pixels; every control
labelled; RTL mirrored by logical properties; focus visible on the Mac.

---

## 11. Open for the owner's decision

1. **The four destinations and their names** (Today, Train, Progress, Library) plus a
   Search tab. This is a real change to how the app is navigated.
2. **Start moving out of the tab bar** into the Train tab and the Today toolbar.
3. **Where Settings lives**: a trailing profile control on Today, and a sidebar row on
   the Mac.
4. **The accent**: kept as the tint, or replaced by Apple's system blue.
5. **Density**: whether the Mac runs at Apple's 13 pt body or keeps a denser 15 pt for
   data-heavy screens.

---

## 12. Order of work

1. This document, agreed.
2. The token and component layer built to it (`web/src/apple/`), with a component
   gallery screen that shows every component in light, dark and increased contrast.
3. Navigation: the tab bar, the sidebar, the toolbar, the search field.
4. Screens, in this order: Today, Train (plan then workout), Progress (activity list
   then activity detail), Library, Settings, then the pushed pages and sheets.
5. The Android shell's chrome: status bar, navigation bar, and the WebView's own
   edge-to-edge behaviour.
