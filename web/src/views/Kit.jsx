// The component gallery: every control in the V2 set, in one place, in the theme, accent
// and type scale currently set. It is a review surface, not a screen in the product, so it
// is reachable only with ?kit in the URL (see App.jsx) and nothing links to it.
//
// The switches here change the page for review only. Theme and contrast set attributes on
// <html>; the accent and the desktop body size go in a style element that is removed when
// the page closes. Nothing here touches the saved settings, so opening the gallery cannot
// change how the app looks the next time it starts.
//
// The accent is settled as Apple's system set, so the switch here is a shortcut through the
// real presets rather than a mock-up: it sets the same data-accent the app's own picker sets.
// The desktop body size is settled too (15 px, tokens.css), so there is nothing to preview.

import { useEffect, useState } from 'react'
import { ActionSheet, Alert, Bar, Button, ChartFrame, DateField, Empty, Group, Menu, Picker, RestTimer, Row, SearchField, SectionHead, Segmented, SetRow, Sheet, Skeleton, Slider, Spinner, Stepper, Tag, Toggle, Toolbar, Value, WorkoutCard } from '../apple/components.jsx'

// HashRouter puts the query inside the fragment: #/kit?theme=light&contrast=more
const params = () => new URLSearchParams(location.hash.split('?')[1] || '')

// A shortcut through the app's own accent presets (lib/format.ts ACCENTS): the switch sets
// data-accent, which is exactly what Settings does, so the components are shown in a real
// accent rather than a colour painted over them. Settings offers the whole set.
const ACCENT_KEYS = [
  { value: 'sky', label: 'Blue' },
  { value: 'indigo', label: 'Indigo' },
  { value: 'teal', label: 'Teal' },
  { value: 'orange', label: 'Orange' },
]

export default function Kit() {
  const [q, setQ] = useState('')
  const [on, setOn] = useState(true)
  const [slider, setSlider] = useState(62)
  const [steps, setSteps] = useState(3)
  const [date, setDate] = useState('2026-12-16')
  const [theme, setTheme] = useState(() => params().get('theme') || document.documentElement.dataset.theme || 'dark')
  const [contrast, setContrast] = useState(() => params().get('contrast') === 'more')
  const [accent, setAccent] = useState(() => params().get('accent') || 'sky')

  // Applied after the app's own theme effect has run, and only while this page is open.
  useEffect(() => {
    const de = document.documentElement
    de.dataset.theme = theme
    de.classList.toggle('ax-kit-contrast', contrast)
    return () => de.classList.remove('ax-kit-contrast')
  }, [theme, contrast])

  // The accent goes on the root the way the app puts it there, and comes off when the page
  // closes, so opening the gallery never leaves the app wearing a different colour.
  useEffect(() => {
    const de = document.documentElement
    const had = de.dataset.accent
    de.dataset.accent = accent
    return () => { if (had) de.dataset.accent = had }
  }, [accent])

  return (
    <div className="ax-kit">
      <header className="ax-kit__head">
        <h1>Kit</h1>
        <p>Every control in the V2 set. Review only: nothing here is saved.</p>
      </header>

      <div className="ax-kit__preview">
        <span className="ax-kit__pgroup">
          <Segmented label="Theme" value={theme} onChange={setTheme} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
        </span>
        <span className="ax-kit__pgroup">
          <span className="ax-kit__plabel">Accent</span>
          <Segmented label="Accent" value={accent} onChange={setAccent} options={ACCENT_KEYS} />
        </span>
        <label className="ax-kit__switchline">
          <span>Increase contrast</span>
          <Toggle checked={contrast} onChange={setContrast} label="Increase contrast" />
        </label>
      </div>

      {/* ---------------------------------------------------------- buttons -- */}
      <SectionHead>Buttons</SectionHead>
      <div className="ax-kit__stack">
        <div className="ax-kit__row">
          <Button variant="prominent">Start workout</Button>
          <Button variant="bordered">Edit</Button>
          <Button variant="tinted">Add set</Button>
        </div>
        <div className="ax-kit__row">
          <Button variant="glass">Share</Button>
          <Button variant="destructive">Delete</Button>
          <Button variant="bordered" disabled>Unavailable</Button>
        </div>
        <div className="ax-kit__row">
          <Button variant="prominent" size="small" icon="plus">Small</Button>
          <Button variant="bordered" size="small" trailingIcon="chevronRight">Small</Button>
          <Button variant="bordered" icon="share">With a glyph</Button>
        </div>
      </div>
      <p className="ax-kit__note">Prominent is the one primary action on a screen. Bordered is everything else. Tinted and destructive are for their named jobs. Glass only sits on a bar.</p>

      {/* -------------------------------------------------------- rows/group -- */}
      <SectionHead>Rows and groups</SectionHead>
      <Group title="Training" footer="A group takes rows, one header and one footer. Separators are inset past the glyph rail.">
        <Row icon="dumbbell" title="Push day" subtitle="6 exercises · last done Tuesday" accessory="chevron" onClick={() => {}} />
        <Row icon="calendar" title="Schedule" value="Mon, Wed, Fri" accessory="chevron" onClick={() => {}} />
        <Row icon="target" title="Weekly goal" value="4 of 5" accessory="check" />
        <Row title="Units" value="Kilograms" />
      </Group>
      <Group title="Account">
        <Row icon="person" title="Lakshan" subtitle="Signed in" accessory="chevron" onClick={() => {}} />
        <Row title="Sync now" onClick={() => {}} disabled />
      </Group>
      <p className="ax-kit__note">A row with an action is a button and takes a press state. A row without one is a line of information. One trailing accessory, never two.</p>

      {/* ---------------------------------------------------------- controls -- */}
      <SectionHead>Controls</SectionHead>
      <Group>
        <Row title="Rest alerts"><Toggle checked={on} onChange={setOn} label="Rest alerts" /></Row>
        <Row title="Weigh-in reminder"><Toggle checked={!on} onChange={v => setOn(!v)} label="Weigh-in reminder" /></Row>
        <Row title="Range">
          <Segmented label="Range" options={[{ value: 'w', label: 'Week' }, { value: 'm', label: 'Month' }, { value: 'y', label: 'Year' }]} />
        </Row>
        <Row title="Search"><SearchField value={q} onChange={setQ} placeholder="Exercises" /></Row>
      </Group>
      <p className="ax-kit__note">A switch is on or off and applies at once. A segmented control picks one of a few, all visible. Anything with more than four choices is a menu, not a segment.</p>

      <SectionHead>Tags</SectionHead>
      <div className="ax-kit__row">
        <Tag>Neutral</Tag>
        <Tag tone="accent">In progress</Tag>
        <Tag tone="done">Done</Tag>
        <Tag tone="warn">Deload</Tag>
      </div>

      {/* --------------------------------------------------- menus/pickers -- */}
      <SectionHead>Menus and pickers</SectionHead>
      <div className="ax-kit__demo">
        <div className="ax-kit__row">
          <Picker label="Split" value="Push / Pull / Legs" onClick={() => {}} />
          <Picker label="Units" value="Kilograms" onClick={() => {}} />
        </div>
        <div className="ax-kit__row" style={{ alignItems: 'flex-start' }}>
          <Menu inline items={[
            { value: 'w', label: 'This week', selected: true },
            { value: 'm', label: 'This month' },
            { value: 'y', label: 'This year' },
          ]} />
          <Menu inline items={[
            { value: 'dup', label: 'Duplicate', icon: 'copy' },
            { value: 'share', label: 'Share', icon: 'share' },
            { value: 'del', label: 'Delete workout', icon: 'trash', tone: 'destructive' },
          ]} />
        </div>
      </div>
      <p className="ax-kit__note">A picker shows the current choice and opens a menu. A menu holds the choices or the actions for one thing; a destructive action sits at the foot, apart from the rest.</p>

      {/* ------------------------------------------------- sheets/dialogs -- */}
      <SectionHead>Sheets and dialogs</SectionHead>
      <div className="ax-kit__demo">
        <Sheet inline title="Finish workout" subtitle="Push day · 14 sets · 52 min" onClose={() => {}}
          actions={<><Button variant="bordered">Keep going</Button><Button variant="prominent">Finish</Button></>}>
          <Row title="Duration" value="52 min" />
          <Row title="Sets" value="14" />
        </Sheet>
        <Alert inline title="Delete this workout?" message="It comes off your history and the sets come off this week's totals. This cannot be undone." confirm="Delete" tone="destructive" onCancel={() => {}} onConfirm={() => {}} />
      </div>
      <p className="ax-kit__note">A sheet is for a task with its own content, and rises from the bottom on the phone. A dialog asks one question and takes one answer; anything longer than a sentence belongs in a sheet.</p>

      {/* -------------------------------------------------- sliders/steppers -- */}
      <SectionHead>Sliders, steppers, dates</SectionHead>
      <Group>
        <Row title="Rest"><Slider value={slider} onChange={setSlider} min={15} max={300} step={15} label="Rest seconds" format={v => v + 's'} /></Row>
        <Row title="Sets"><Stepper value={steps} onChange={setSteps} min={1} max={10} /></Row>
        <Row title="Reps"><Stepper value={8} onChange={() => {}} min={1} max={30} unit="reps" /></Row>
        <Row title="Date"><DateField value={date} onChange={setDate} label="Started" /></Row>
      </Group>
      <p className="ax-kit__note">A slider is for a value with a range and no exact answer needed. A stepper is for a whole number you nudge. A date is a field, never a free-text box.</p>

      {/* ------------------------------------------------------ domain bits -- */}
      <SectionHead>Pushed pages</SectionHead>
      <Toolbar title="Push day" sub="6 exercises · 14 sets" onBack={() => {}} action={<Button variant="bordered" size="small" icon="pencil">Edit</Button>} />
      <p className="ax-kit__note">A page you arrive at from another page carries this bar: a way back, its name, at most one action. The screens reached from a tab keep the collapsing large title.</p>

      <SectionHead>Workout and sets</SectionHead>
      <div className="ax-kit__domain">
        <WorkoutCard title="Pull Day" meta="6 exercises · about 52 min" progress={0.35} onAction={() => {}} />
        <Group title="Bench press">
          <SetRow index="1" weight="80" reps="8" done onToggle={() => {}} />
          <SetRow index="2" weight="80" reps="8" done onToggle={() => {}} />
          <SetRow index="3" weight="82.5" reps="6" onToggle={() => {}} note="last was 80" />
        </Group>
      </div>
      <p className="ax-kit__note">A set row is the number, the weight and the reps, and one circle that marks it done. Nothing in it is a text field until you tap it.</p>

      <SectionHead>Rest</SectionHead>
      <RestTimer remaining={95} progress={0.37} onAdd={() => {}} onSkip={() => {}} />
      <p className="ax-kit__note">The rest between sets: the time is the largest thing on the screen, the bar says how much of it is spent, and the two things you might do sit under it.</p>

      <SectionHead>Action sheet</SectionHead>
      <ActionSheet inline title="This workout" items={[
        { value: 'edit', label: 'Edit sets', icon: 'pencil' },
        { value: 'repeat', label: 'Repeat this workout', icon: 'repeat' },
        { value: 'del', label: 'Delete workout', icon: 'trash', tone: 'destructive' },
      ]} onPick={() => {}} onCancel={() => {}} />
      <p className="ax-kit__note">An action sheet lists what you can do to one thing. Cancel is last and apart, and a destructive action is red, never the first row.</p>

      {/* ------------------------------------------------------ progress/data -- */}
      <SectionHead>Progress and values</SectionHead>
      <Group>
        <Row title="Week"><div className="ax-kit__bar"><Bar value={0.6} label="Week" /></div></Row>
        <Row title="Goal"><div className="ax-kit__bar"><Bar value={1} label="Goal" /></div></Row>
        <Row title="Syncing"><div className="ax-kit__bar"><Bar label="Syncing" /></div></Row>
      </Group>
      <div className="ax-kit__row ax-kit__values">
        <Value value="72.4" unit="kg" caption="Bodyweight" />
        <Value value="4" unit="/ 5" caption="Sessions this week" />
        <Value value="12.6" unit="t" caption="Volume, last 7 days" />
      </div>

      {/* --------------------------------------------------------- loading -- */}
      <SectionHead>Loading</SectionHead>
      <Group>
        <Row title="Checking the server"><Spinner /></Row>
      </Group>
      <div className="ax-kit__loadcard"><Skeleton lines={3} /></div>
      <p className="ax-kit__note">A spinner when the wait is short and nothing can be guessed about the shape of what is coming. A skeleton when the shape is known, so the layout does not jump when it lands.</p>

      {/* ----------------------------------------------------- chart frame -- */}
      <SectionHead>Chart frame</SectionHead>
      <ChartFrame title="Volume, last 8 weeks" value="12.6" unit="t" axis={['W1', 'W4', 'W8']}
        caption="Every chart on every screen keeps these proportions: the title, the number it is about, the plot, then the axis.">
        <svg viewBox="0 0 300 108" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 84 L37 76 L75 80 L112 62 L150 66 L187 48 L225 52 L262 34 L300 26" fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </ChartFrame>

      {/* ------------------------------------------------------------ empty -- */}
      <SectionHead>Empty state</SectionHead>
      <Group>
        <Empty icon="clipboard" title="No workouts yet" body="Finish a session and it lands here, with the sets, the weights and how long it took." action={<Button variant="prominent">Start a workout</Button>} />
      </Group>
      <p className="ax-kit__note">An empty state says what would be here, and gives the one action that puts something here.</p>

      {/* ------------------------------------------------------------- type -- */}
      <SectionHead>Type scale</SectionHead>
      <Group>
        <div className="ax-kit__type">
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-large-title)', letterSpacing: 'var(--ax-large-title-ls)', lineHeight: 'var(--ax-large-title-lh)' }}>Large title</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-title-1)', letterSpacing: 'var(--ax-title-1-ls)', lineHeight: 'var(--ax-title-1-lh)' }}>Title 1</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-title-2)', letterSpacing: 'var(--ax-title-2-ls)', lineHeight: 'var(--ax-title-2-lh)' }}>Title 2</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-title-3)', letterSpacing: 'var(--ax-title-3-ls)', lineHeight: 'var(--ax-title-3-lh)' }}>Title 3</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-headline)', fontWeight: 'var(--ax-headline-w)', letterSpacing: 'var(--ax-headline-ls)' }}>Headline</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-body)', letterSpacing: 'var(--ax-body-ls)', lineHeight: 'var(--ax-body-lh)' }}>Body: the weight went up this week, and the last set felt easier than the one before it.</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-subhead)', letterSpacing: 'var(--ax-subhead-ls)' }}>Subhead: a supporting line under a title</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-footnote)', letterSpacing: 'var(--ax-footnote-ls)' }}>Footnote: where a number came from, or what a switch does</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-caption-1)', letterSpacing: 'var(--ax-caption-1-ls)' }}>Caption 1: a label under a tile</p>
          <p className="ax-kit__t" style={{ fontSize: 'var(--ax-caption-2)', letterSpacing: 'var(--ax-caption-2-ls)' }}>Caption 2: the smallest label the set uses</p>
        </div>
      </Group>
    </div>
  )
}
