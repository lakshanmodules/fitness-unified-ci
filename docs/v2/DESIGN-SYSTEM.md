# V2 design system

**Status: draft for the owner's review.**

This is the document the screens are built against. Its job is to stop the next
screen drifting back to V1. Every number below is **our own decision**, informed by
Apple's published Human Interface Guidelines, or is marked **judgement** with the
reason for it.

**Not derived from Apple's design-resource files.** Apple's Design Resources licence
permits their kits "solely for creating mock-ups of user interfaces designed for use in
software products that run only on Apple's macOS, iOS, watchOS, tvOS and/or visionOS",
and forbids using them for any other platform. This app is a web app and an Android
app, so that permission does not reach it. Nothing in this document, in the tokens or
in the screens comes from those files, and none of them is committed to either
repository. What we use is the published guidance, read as a specification, and our own
judgement on top of it.

The Home screen in this branch is a restyle of openGym's card stack. It is a probe.
The structure below replaces it.

---

## 1. Sources

| Source | What it settles |
| --- | --- |
| Human Interface Guidelines: **Materials** | A functional layer for controls and navigation that floats above content; two glass variants; standard materials in the content layer |
| HIG: **Color** | System colours adapt across light and dark; don't use one colour for two meanings; supply every appearance for a custom colour |
| HIG: **Typography** | System font; iOS 17 pt default and 11 pt floor; macOS 13 pt and 10 pt; avoid light weights; hierarchy through weight, size and colour |
| HIG: **Layout** | Visual hierarchy, alignment and grouping, progressive disclosure, controls differentiated from content, content extending under bars |
| HIG: **Tab bars**, **Toolbars**, **Sidebars** | Navigation only in a tab bar; labels; don't hide or disable items; toolbar grouping; sidebars on the leading edge, hideable |
| Apple's public statements about the 27 releases | That the glass gains a user-controlled tint, icons are redrawn, and the Mac gets one uniform toolbar, edge-to-edge sidebars and a single tighter window radius |

Everything else here, including every number, is ours. Section 11 lists the places the
HIG does not specify and we had to decide.

---

## 2. Principles

1. **Content is the interface.** The functional layer floats above the content and
   never competes with it. Glass is never used in the content layer.
2. **One hierarchy per screen.** One title, one primary action, everything else
   grouped under them.
3. **Structure over decoration.** Grouping, alignment and spacing carry meaning.
4. **Standard components first.** A screen may not fork a component; the component
   set changes first.
5. **The platform is not one platform.** The phone is narrow and vertical; the desktop
   is a wide canvas. Same anatomy, different chrome.

---

## 3. Navigation

### Phone: Today, Train, Start, Progress, Library

Settled with the owner on 16 Dec: two destinations either side of the middle Start
control. Search is not a destination.

| Where | What it is | Absorbs from V1 |
| --- | --- | --- |
| **Today** | What to do now, the week at a glance, streak, check-in | Home |
| **Train** | Plan, programmes, the workout screen, session history | Plan, RoutineEdit, Programmes, Workout, Record |
| **Start** (middle) | The one action: a workout, or an activity | The V1 centre button |
| **Progress** | What the training produced: activities, stats, body, goals, gear, health, journal | Stats, Activities, ActivityDetail, Measurements, ProgressPhotos, Goals, Gear, Health, Journal |
| **Library** | The exercise catalogue and the body map | Library, Muscles |

**Start is the middle control, and it asks.** Tapping it offers a **Workout** (sets and
reps, from the plan) or an **Activity** (walk, run, ride, swim, hike, or anything else,
recorded with the phone or logged by hand). A long press still goes straight to the
workout picker, and while a session is running the control reads Resume and returns to
it rather than opening the menu. This is the one place the system's own advice is set
aside on the owner's word: a tab bar is for navigation and Start is an action, so it is
drawn as a distinct circular control rather than as a sixth tab.

**Search is one control in every header, Home included.** A magnifier sits in the
header of each screen; tapping it expands a full-width field over the page, and Cancel or
Escape collapses it. It is the same control with the same results and the same grouping
everywhere: exercises, then routines, then activities. Nothing sits in the header as a
permanent field, so Home keeps its vertical space, and nothing lives behind a sixth tab.

**Settings is the gear on Today, pushed, and not a tab.** Settled with the owner on
16 Dec, matching upstream: a gear at the trailing edge of Today's header, beside the
search magnifier, opens Settings as a full screen with a back to Today, and Today stays
the lit tab while it is open. The desktop sidebar keeps a Settings row at its foot, which
is the same screen by another door. The account is a row inside Settings, not a control
in the header.

**Not in the bar.** Coach, Community, Trainer, Admin, API tokens and Integrations are
pushed pages from where they belong.

![Today, with the new bar](screenshots/nav-today-phone-402x874.png)
![The Start menu](screenshots/start-menu-phone-402x874.png)
![The activity list behind Start](screenshots/start-menu-activity-phone-402x874.png)
![Search, opened from a page header](screenshots/search-overlay-phone-402x874.png)
![Today in the light appearance](screenshots/today-light-phone-402x874.png)
![Settings, pushed from the gear on Today](screenshots/settings-phone-402x874.png)
![Progress](screenshots/progress-phone-402x874.png)
![Today on the desktop](screenshots/nav-today-mac-1512x993.png)

### Desktop and tablet: a sidebar and one toolbar

At 1024 px and wider the tab bar becomes a **sidebar** on the leading edge, with one
glyph per destination and Settings at its foot, and the window gets **one uniform
toolbar** carrying the section title and the primary actions, including the same search
magnifier as on the phone. The sidebar can be hidden, and content extends beneath it.

### Depth

Sheets for interrupting tasks, popovers and menus for choices attached to a control,
pushed pages for depth, and full screen only for the running workout.

---

## 4. Type

The system font, and only the system font: no face is bundled, so the app takes
whatever the platform considers its system text. The sizes are ours, chosen to give a
phone reading size of 17 px and a desktop one of 15 px with a clear step between
levels.

| Style | Phone size | Phone line height | Desktop size | Desktop line height | Weight |
| --- | --- | --- | --- | --- | --- |
| Large title | 34 | 41 | 26 | 32 | 400 |
| Title 1 | 28 | 34 | 22 | 26 | 400 |
| Title 2 | 22 | 28 | 17 | 22 | 400 |
| Title 3 | 20 | 25 | 15 | 20 | 400 |
| Headline | 17 | 22 | 15 | 20 | 600 phone, 700 desktop |
| Body | 17 | 22 | 15 | 20 | 400 |
| Callout | 16 | 21 | 14 | 19 | 400 |
| Subheadline | 15 | 20 | 13 | 18 | 400 |
| Footnote | 13 | 18 | 12 | 16 | 400 |
| Caption 1 | 12 | 16 | 12 | 16 | 400 |
| Caption 2 | 11 | 13 | 11 | 14 | 400 |

Titles are **regular weight**: the emphasis in a title comes from its size, not from
bolding it. Nothing goes below 11 px on either platform.

The desktop body step is **15 px**, not 13. The owner left the choice to us as the one
that is best and scalable, and this is a data-dense app: at 13 px a set row or a stat is
something you lean in to read on a 1512 px window. The step below the body moves with it,
so a footnote is 12 and a caption 11.
Tracking is ours (see §11): it tightens as size grows, the way an optical size axis
would.

---

## 5. Colour

Our palette, in two appearances. Nothing here is a system colour borrowed by name; the
values were chosen and then checked for contrast (§11).

| Role | Dark | Light |
| --- | --- | --- |
| Page | `#000000` | `#F2F2F7` |
| Card | `#1C1C1E` | `#FFFFFF` |
| Raised (bar, sheet) | `#2C2C2E` | `#FFFFFF` |
| Separator | `rgba(255,255,255,0.12)` | `rgba(0,0,0,0.12)` |
| Separator, opaque | `#38383A` | `#C6C6C8` |
| Control fill | `rgba(120,120,128,0.36)` | `rgba(120,120,120,0.20)` |
| Text, primary | `#FFFFFF` | `#000000` |
| Text, secondary | `rgba(235,235,245,0.60)` | `rgba(60,60,67,0.60)` |
| Text, tertiary | `rgba(235,235,245,0.30)` | `rgba(60,60,67,0.30)` |

Status colours: red `#FF4245` / `#FF383C`, orange `#FF9230` / `#FF8D28`, yellow
`#FFD600` / `#FFCC00`, green `#30D158` / `#34C759`. They mean one thing each: green is
done, orange needs attention, red is destructive or overreaching.

**The accent is a tint, not a surface.** It appears on the primary action's fill, the
selected tab, one glyph per row and status. Never as a card fill, never carrying body
text.

**The accent is one of Apple's system colours**, on the owner's word: blue, indigo,
purple, pink, red, orange, yellow, green, teal, mint and brown, each with its dark and
light value and a light-theme ink measured at 4.5:1 or better. The custom lime the app
used to wear is retired, and a profile still carrying it resolves to the default. The
default is **blue**, the platform's own tint. Several are offered and the final set is
confirmed once the app is finished, so nothing is collapsed to one yet. The three
earlier candidates in `PALETTES.md` stay as the record of how the choice was made.

**Increase contrast** is ours to provide: the HIG asks for it and does not give values,
so the app raises the glass opacity and the separator weight when the system asks.

---

## 6. Materials

| Layer | What | Values |
| --- | --- | --- |
| Functional, large (nav bar, tab bar, sidebar, toolbar) | Bar glass | `#1A1A1A` at 90% over a 30 px backdrop blur at 120% saturation; light appearance `#FFFFFF` at 70% |
| Functional, small (a floating control) | Control glass | `#000000` over a 6 px blur |
| Functional, over media | Clear glass | `#F8F8F8` at 12% over a 3 px blur, with a dim layer behind it when the content is bright |
| Content | Standard surface | The card and raised colours above, with no blur |
| Edge | Scroll edge effect | A masked blur where content meets a bar, one per edge, soft on the phone and harder on the desktop |

Glass has to be a real layer above the page. A backdrop filter inside an isolated
stacking context samples nothing and leaves only the tint, which is the bug the first
pass hit.

---

## 7. Shape, spacing and layout

- **Radii**: a grouped card 27, a row inside it concentric (27 minus the padding), a
  control 13, a small chip 10, a capsule for anything that should read as a pill.
- **Content margins**: 20 px on the phone, 20 px in a desktop window, 16 px inside a
  sheet.
- **Bars**: tab bar 62 px high with 54 px items; sidebar 256 px wide; rows inside a
  list 44 px high.
- **Spacing**: a 4 px grid, 4 / 8 / 12 / 16 / 20 / 24 / 32 / 44.
- **Hit targets** are 44×44 px minimum whatever the glyph inside them.
- **Safe areas** are respected; a floating bar adds its own height plus a margin to the
  scrolling content so the last item clears it.

---

## 8. Component set

Navigation: nav bar with a collapsing large title, tab bar (default, selected, search),
sidebar, toolbar, search field, scroll edge effect.

Containers: grouped card, inset grouped list, row (leading glyph, title, subtitle,
trailing accessory), section header and footer, disclosure group, sheet, popover, menu,
alert, action sheet.

Controls: switch, segmented control, slider, stepper, picker, date and time field, text
field, search field.

Buttons, in four weights, each with idle, pressed and disabled: **prominent** (the one
primary action, filled with the accent), **bordered**, **bordered tinted**,
**destructive**, plus a **glass** variant for buttons that sit on the functional layer.
A focus ring for keyboard use.

Data: value and caption, progress bar, progress indicator, chart frame, badge, empty
state, loading placeholder, share sheet.

**Icons are our own** (`Icon.jsx`): no SF Symbols and nothing drawn close enough to be
confused with them.

**Domain components** (ours): workout card, set row, rest timer, body map, activity row
with map thumbnail, streak.

### Built so far

The set is in `web/src/apple/components.jsx`, with its rules in `web/src/apple/system.css`.
A screen takes its controls from there; a control that is missing is added to that file
first, with its states.

Built: `Button` (prominent, bordered, tinted, destructive, glass, three sizes, idle,
pressed, disabled), `Group`, `Row`, `SectionHead`, `Toggle`, `Segmented`, `Tag`, `Bar`,
`SearchField`, `Value`, `Empty`, `Sheet`, `Alert`, `ActionSheet`, `Menu`, `Picker`,
`Slider`, `Stepper`, `DateField`, `Spinner`, `Skeleton`, `ChartFrame`, `Toolbar` for a
pushed page, and the first three domain components: `SetRow`, `WorkoutCard` and
`RestTimer`.

Every component can be seen at once on the gallery page, which is reachable only by
typing it: `#/kit` in the app's own URL, with `?theme=dark` or `?theme=light`,
`&contrast=more` for Increase Contrast, and `&accent=sky|indigo|teal|orange` for a
shortcut through the real accent presets. Nothing in the product links to it, and none of
its switches touch the saved settings. It is the place to check a new control against the
theme and the accent before a screen uses it.

The accent switch is a shortcut, not a mock: it sets the same `data-accent` the app's own
picker sets, so what the gallery shows is the component in a real preset.

![The component set, dark](screenshots/kit-dark-phone-402x874.png)
![The component set, light, in indigo](screenshots/kit-light-phone-402x874.png)
![The component set, increased contrast](screenshots/kit-contrast-phone-402x874.png)
![The component set, amber](screenshots/kit-amber-phone-402x874.png)
![The component set, desktop](screenshots/kit-dark-mac-1512x993.png)
![The component set, desktop with the 15 px body](screenshots/kit-body15-mac-1512x993.png)

![The domain components](screenshots/kit-domain-phone-402x874.png)

Still to build: the share sheet, the popover, and the rest of the domain components at
the end of this section (body map, activity row, streak). They arrive with the screens
that need them, and each one is added to the gallery in the same pass.

---

## 9. Motion

Springs, not linear eases: `cubic-bezier(.32,.72,0,1)`, 150 ms for a press, 260 ms for
a bar or a sheet, 420 ms for a large transition. Press scales to 97%. The large title
collapses over 44 px of scroll. `prefers-reduced-motion` removes every transition and
keeps the state change.

---

## 10. Accessibility

Dynamic Type honoured by scaling the type tokens rather than fixing pixels; increase
contrast and reduce transparency answered with our own variants; 44 px targets; every
control labelled; RTL mirrored with logical properties; focus visible on the desktop.

---

## 11. What we decided because the guidance does not

1. **Letter spacing.** The HIG asks for legibility and does not give tracking, so the
   values in §4 are ours.
2. **Increase-contrast variants.** The HIG requires them and gives no values.
3. **A spacing scale.** Ours, the 4 px grid.
4. **Motion timings.** Ours.
5. **Every colour value.** Chosen here and contrast-checked, not copied from a system
   palette.
6. **The icon set.** Our own drawings.

Settled with the owner on 16 Dec, in his words:

1. **The navigation**: "Today, Train, (middle should be start button ...), progress and
   library + search". Built as in §3.
2. **Start** stays the middle control and does not move into the Train tab. Built.
3. **Settings**: the gear at the trailing edge of Today's header, opened as a pushed full
   screen with Today still the lit tab, matching upstream. Built.
4. **The accent**: "switch to modern and beautiful apple accents". Apple's system set,
   not a custom tint. Built.
5. **Density**: "whichever is best and scalable". Chosen: a 15 px desktop body, §4.
6. **The palettes**: "multiple and confirmed once app is finalised". Every accent stays
   available; none is collapsed to one. Built.

---

## 12. Presentation: how a screen is shown for review

A screen for review is rendered at one of two viewport sizes and shown as the page
itself: **402 × 874** for the phone and **1512 × 993** for the desktop, both at 2×.
Both are page sizes we chose to review at, not device sizes, and the render is the
page, not a picture of a phone: **no drawn or rendered Apple hardware appears in any
review image**, because Apple's trademark guidance does not allow it.

The capture is reproducible from a clean clone: `web/scripts/screenshots/shoot.mjs`
takes the page at those sizes and `serve.mjs` serves the built demo bundle.

---

## 13. Change log

**This revision** removes everything that came from Apple's design-resource files,
after their licence was read: the section that reconciled this document against those
files value by value, the device-frame presentation rule, the drawn device frames in
the screenshots, and the framing script. The values themselves stay, restated as our
own decisions, and a few of them changed with the rewrite because they are now chosen
rather than copied: a card is 27 px, the phone's content margin is 20 px, the tab bar
is 62 px with 54 px items, the desktop sidebar is 256 px, bar glass is a 30 px blur at
120% saturation, and titles are regular weight.

**The component layer, this pass.** The first slice of §8 is built and shown on the
gallery page: buttons in five weights and three sizes, grouped cards with rows, section
heads, switch, segmented control, tag, progress bar, search field, value with caption,
empty state. Its rules are in `system.css` under the same tokens as everything else, and
the gallery is the place a new control is checked in dark, light and increased contrast
before a screen uses it.

**Navigation, accent and density, settled.** The tab bar is Today, Train, the middle
Start, Progress and Library; Start opens a menu that asks whether this is a workout or an
activity, and resumes a running session instead. Search left the bar on the owner's
second instruction the same day: it is one magnifier in every header, expanding into a
full-width field, rather than a tab or a permanent field on Home. The accent is Apple's
system set with blue as the default, the custom lime retired. The desktop body step is
15 px. All three were the owner's calls, quoted in §11.

**The domain layer starts.** The pushed-page toolbar, the action sheet, the set row, the
workout card and the rest timer are built to the same rules and shown on the gallery.

**The rest of the set, and the bottom edge.** Sheets, dialogs, menus, pickers, sliders,
steppers, date fields, the spinner, the skeleton and the chart frame are built the same
way. Two things were fixed along the way: the bottom scroll edge effect now exists (it
was described in §6 and drawn nowhere), so content approaching the floating tab bar
dissolves instead of being cut in half by it, and the gallery gained previews for the two
open decisions a component can show, the accent and the 15 px desktop body size, rather
than picking one.
