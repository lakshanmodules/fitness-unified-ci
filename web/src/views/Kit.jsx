// The component gallery: every control in the V2 set, in one place, in the theme and
// accent currently set. It is a review surface, not a screen in the product, so it is
// reachable only with ?kit in the URL (see App.jsx) and nothing links to it.
//
// The theme and contrast switches here change the page for review only. They set an
// attribute on <html> and never touch the saved settings, so opening the gallery cannot
// change how the app looks the next time it starts.

import { useEffect, useState } from 'react'
import { Bar, Button, Empty, Group, Row, SearchField, SectionHead, Segmented, Tag, Toggle, Value } from '../apple/components.jsx'

// HashRouter puts the query inside the fragment: #/kit?theme=light&contrast=more
const params = () => new URLSearchParams(location.hash.split('?')[1] || '')

export default function Kit() {
  const [q, setQ] = useState('')
  const [on, setOn] = useState(true)
  const [theme, setTheme] = useState(() => params().get('theme') || document.documentElement.dataset.theme || 'dark')
  const [contrast, setContrast] = useState(() => params().get('contrast') === 'more')

  // Applied after the app's own theme effect has run, and only while this page is open.
  useEffect(() => {
    const de = document.documentElement
    de.dataset.theme = theme
    de.classList.toggle('ax-kit-contrast', contrast)
    return () => de.classList.remove('ax-kit-contrast')
  }, [theme, contrast])

  return (
    <div className="ax-kit">
      <header className="ax-kit__head">
        <h1>Kit</h1>
        <p>Every control in the V2 set. Review only: nothing here is saved.</p>
      </header>

      <div className="ax-kit__switches">
        <Segmented label="Theme" value={theme} onChange={setTheme} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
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

      <SectionHead>Tags</SectionHead>
      <div className="ax-kit__row">
        <Tag>Neutral</Tag>
        <Tag tone="accent">In progress</Tag>
        <Tag tone="done">Done</Tag>
        <Tag tone="warn">Deload</Tag>
      </div>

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

      {/* ------------------------------------------------------------ empty -- */}
      <SectionHead>Empty state</SectionHead>
      <Group>
        <Empty icon="clipboard" title="No workouts yet" body="Finish a session and it lands here, with the sets, the weights and how long it took." action={<Button variant="prominent">Start a workout</Button>} />
      </Group>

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
