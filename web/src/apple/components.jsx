// The V2 component set, built from scratch to docs/v2/DESIGN-SYSTEM.md §8.
//
// Every screen takes its controls from here. A screen does not draw its own button,
// row or switch: if something is missing, it is added here first, with its states.
// Nothing in this file comes from Apple's design-resource files; the rules it follows
// are the published Human Interface Guidelines, and the values are ours.
//
// Naming is plain: Button, Row, Group, SectionHead, Toggle, Segmented, Tag, Bar,
// SearchField, Empty, Value. The classes are all ax-* so they cannot collide with the
// openGym sheet the screens not yet reworked still use.

import { useId, useState } from 'react'
import Icon from '../components/Icon.jsx'

/* ------------------------------------------------------------------ Button -- */
// Four weights, each with idle, pressed and disabled. A capsule on the phone; the
// desktop keeps rounded rectangles for the small sizes, as the guidance asks.
export function Button({ variant = 'bordered', size = 'regular', icon, trailingIcon, disabled, children, ...rest }) {
  const cls = ['ax-button', 'ax-button--' + variant, size === 'small' ? 'ax-button--small' : ''].filter(Boolean).join(' ')
  return (
    <button type="button" className={cls} disabled={disabled} {...rest}>
      {icon ? <Icon name={icon} className="ax-button__icon" /> : null}
      <span>{children}</span>
      {trailingIcon ? <Icon name={trailingIcon} className="ax-button__icon" /> : null}
    </button>
  )
}

/* ------------------------------------------------------------------- Group -- */
// A grouped surface: cards of rows with one header and one footer, the way a settings
// screen is built. Children are rows; separators are drawn between them, inset past the
// glyph rail, and never after the last one.
export function Group({ title, footer, children, className = '' }) {
  return (
    <section className={'ax-group ' + className}>
      {title ? <h2 className="ax-group__title">{title}</h2> : null}
      <div className="ax-group__body">{children}</div>
      {footer ? <p className="ax-group__footer">{footer}</p> : null}
    </section>
  )
}

/* --------------------------------------------------------------------- Row -- */
// One line of a group: optional tinted glyph, a title, an optional subtitle, and at
// most one trailing accessory. A row with onClick is a button and gets a press state.
export function Row({ icon, tint, glyphTone, title, subtitle, value, accessory, onClick, children, disabled }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'ax-row' + (onClick ? ' ax-row--tappable' : '')} onClick={onClick} disabled={onClick ? disabled : undefined} type={onClick ? 'button' : undefined}>
      {icon ? <span className={'ax-row__glyph' + (glyphTone === 'soft' ? ' ax-row__glyph--soft' : '')} style={tint ? { background: tint } : undefined} aria-hidden="true"><Icon name={icon} /></span> : null}
      <span className="ax-row__text">
        <span className="ax-row__title">{title}</span>
        {subtitle ? <span className="ax-row__subtitle">{subtitle}</span> : null}
      </span>
      {value ? <span className="ax-row__value">{value}</span> : null}
      {children}
      {accessory === 'chevron' ? <Icon name="chevronRight" className="ax-row__chevron" /> : null}
      {accessory === 'check' ? <Icon name="check" className="ax-row__check" /> : null}
    </Tag>
  )
}

/* -------------------------------------------------------------- SectionHead -- */
export function SectionHead({ children, action }) {
  return (
    <div className="ax-sectionhead">
      <h3>{children}</h3>
      {action}
    </div>
  )
}

/* ------------------------------------------------------------------ Toggle -- */
export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="ax-switch" onClick={() => onChange(!checked)}>
      <span className="ax-switch__knob" />
    </button>
  )
}

/* --------------------------------------------------------------- Segmented -- */
// A segmented control: one row of mutually exclusive choices. It keeps its own
// selection when uncontrolled, so a gallery can show it working.
export function Segmented({ options, value, onChange, label }) {
  const id = useId()
  const [inner, setInner] = useState(value ?? options[0]?.value)
  const current = value ?? inner
  const pick = v => { setInner(v); onChange?.(v) }
  return (
    <div className="ax-segmented" role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={current === o.value} id={id + o.value}
          className={'ax-segmented__item' + (current === o.value ? ' is-on' : '')} onClick={() => pick(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* --------------------------------------------------------------------- Tag -- */
export function Tag({ children, tone = 'neutral' }) {
  return <span className={'ax-tag ax-tag--' + tone}>{children}</span>
}

/* --------------------------------------------------------------------- Bar -- */
// A progress bar. The value is 0 to 1; a bar with no value is indeterminate and gets
// the moving treatment, which Reduce Motion stops in place.
export function Bar({ value, label }) {
  const pct = value == null ? null : Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div className={'ax-bar' + (pct == null ? ' is-indeterminate' : '')} role="progressbar" aria-label={label}
      aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
      <span className="ax-bar__fill" style={pct == null ? undefined : { width: pct + '%' }} />
    </div>
  )
}

/* ------------------------------------------------------------- SearchField -- */
export function SearchField({ value, onChange, placeholder = 'Search', label, autoFocus }) {
  return (
    <label className="ax-search">
      <Icon name="magnifier" className="ax-search__icon" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder} autoFocus={!!autoFocus} />
      {value ? <button type="button" className="ax-search__clear" onClick={() => onChange('')} aria-label="Clear">×</button> : null}
    </label>
  )
}

/* ------------------------------------------------------------------- Value -- */
// A number and its caption: the smallest unit of data display, used in lists and tiles.
export function Value({ value, unit, caption, tone }) {
  return (
    <span className="ax-value">
      <span className="ax-value__number" style={tone ? { color: tone } : undefined}>{value}{unit ? <span className="ax-value__unit">{unit}</span> : null}</span>
      {caption ? <span className="ax-value__caption">{caption}</span> : null}
    </span>
  )
}

/* ------------------------------------------------------------------- Empty -- */
export function Empty({ icon = 'info', title, body, action }) {
  return (
    <div className="ax-empty">
      <Icon name={icon} className="ax-empty__icon" />
      <p className="ax-empty__title">{title}</p>
      {body ? <p className="ax-empty__body">{body}</p> : null}
      {action}
    </div>
  )
}

/* ------------------------------------------------------------------ Sheet -- */
// A sheet: a panel that rises from the bottom edge on the phone and centres as a
// dialog on the desktop. `inline` renders the panel in place with no scrim, which is
// how the gallery shows it; a real screen mounts it over the page.
export function Sheet({ title, subtitle, onClose, children, actions, inline }) {
  const panel = (
    <div className={'ax-sheet__panel' + (inline ? ' is-inline' : '')} role={inline ? undefined : 'dialog'} aria-modal={inline ? undefined : 'true'} aria-label={title}>
      <span className="ax-sheet__grabber" aria-hidden="true" />
      <div className="ax-sheet__head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {onClose ? <button type="button" className="ax-sheet__close" onClick={onClose} aria-label="Close"><Icon name="xmark" /></button> : null}
      </div>
      <div className="ax-sheet__body">{children}</div>
      {actions ? <div className="ax-sheet__actions">{actions}</div> : null}
    </div>
  )
  if (inline) return <div className="ax-sheet is-inline">{panel}</div>
  return (
    <div className="ax-sheet">
      <div className="ax-sheet__scrim" onClick={onClose} />
      {panel}
    </div>
  )
}

/* ------------------------------------------------------------------ Alert -- */
// A question the app has to ask before it does something: a title, one sentence, and
// the two answers. The confirm action carries the tone, so a destructive one is red.
export function Alert({ title, message, confirm, cancel = 'Cancel', tone, onConfirm, onCancel, inline }) {
  return (
    <div className={'ax-alert' + (inline ? ' is-inline' : '')} role={inline ? undefined : 'alertdialog'} aria-label={title}>
      <div className="ax-alert__panel">
        <h2>{title}</h2>
        {message ? <p>{message}</p> : null}
        <div className="ax-alert__actions">
          <Button variant="bordered" onClick={onCancel}>{cancel}</Button>
          <Button variant={tone === 'destructive' ? 'destructive' : 'prominent'} onClick={onConfirm}>{confirm}</Button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- Menu -- */
// A menu of choices in a floating panel: a checkmark on the current one, an optional
// destructive row at the foot. `inline` puts the panel in the flow for review.
export function Menu({ items, onPick, inline }) {
  return (
    <div className={'ax-menu' + (inline ? ' is-inline' : '')} role="menu">
      {items.map(it => (
        <button key={it.value ?? it.label} type="button" role="menuitem" disabled={it.disabled}
          className={'ax-menu__item' + (it.tone === 'destructive' ? ' is-destructive' : '')} onClick={() => onPick?.(it.value ?? it.label)}>
          {it.icon ? <Icon name={it.icon} className="ax-menu__icon" /> : null}
          <span className="ax-menu__label">{it.label}</span>
          {it.selected ? <Icon name="check" className="ax-menu__check" /> : null}
        </button>
      ))}
    </div>
  )
}

/* ----------------------------------------------------------------- Picker -- */
// One choice out of a few, shown as the value with a pair of chevrons. The menu itself
// is the Menu above; the gallery shows the closed state and an open menu beside it.
export function Picker({ label, value, onClick }) {
  return (
    <button type="button" className="ax-picker" onClick={onClick}>
      <span className="ax-picker__label">{label}</span>
      <span className="ax-picker__value">{value}</span>
      <Icon name="chevronsUpDown" className="ax-picker__chevrons" />
    </button>
  )
}

/* ----------------------------------------------------------------- Slider -- */
export function Slider({ value, onChange, min = 0, max = 100, step = 1, label, format }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className="ax-slider">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        style={{ '--ax-slider-pct': pct + '%' }} onChange={e => onChange(Number(e.target.value))} />
      <span className="ax-slider__value">{format ? format(value) : value}</span>
    </div>
  )
}

/* ---------------------------------------------------------------- Stepper -- */
export function Stepper({ value, onChange, min = 0, max = 99, step = 1, unit }) {
  return (
    <div className="ax-stepper">
      <button type="button" aria-label="Less" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}><Icon name="minus" /></button>
      <span className="ax-stepper__value">{value}{unit ? <span className="ax-stepper__unit">{unit}</span> : null}</span>
      <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}><Icon name="plus" /></button>
    </div>
  )
}

/* ------------------------------------------------------------- DateField -- */
export function DateField({ value, onChange, label }) {
  return (
    <label className="ax-datefield">
      <span className="ax-datefield__label">{label}</span>
      <input type="date" value={value} onChange={e => onChange(e.target.value)} />
      <Icon name="calendar" className="ax-datefield__icon" />
    </label>
  )
}

/* ---------------------------------------------------------------- Spinner -- */
export function Spinner({ label = 'Loading' }) {
  return <span className="ax-spinner" role="status" aria-label={label}><span className="ax-spinner__ring" /></span>
}

/* --------------------------------------------------------------- Skeleton -- */
// A loading placeholder with the shape of the thing that is coming, so the layout does
// not jump when it arrives. Under Reduce Motion it holds still.
export function Skeleton({ lines = 2, height, radius }) {
  return (
    <div className="ax-skeleton" aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <span key={i} className="ax-skeleton__line" style={{ height: height ?? 14, width: i === lines - 1 && lines > 1 ? '62%' : '100%', borderRadius: radius ?? 7 }} />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------- ChartFrame -- */
// The frame a chart lives in: what it is, the number it is about, and the plot area.
// The plot itself is the screen's business (Home draws with LineChart); this holds the
// title, the headline value, the baseline grid and the axis labels so every chart on
// every screen has the same proportions.
export function ChartFrame({ title, value, unit, caption, children, axis }) {
  return (
    <div className="ax-chart">
      <div className="ax-chart__head">
        <h3>{title}</h3>
        {value != null ? <Value value={value} unit={unit} /> : null}
      </div>
      <div className="ax-chart__plot">{children}</div>
      {axis ? <div className="ax-chart__axis">{axis.map(a => <span key={a}>{a}</span>)}</div> : null}
      {caption ? <p className="ax-chart__caption">{caption}</p> : null}
    </div>
  )
}

/* ---------------------------------------------------------------- Toolbar -- */
// The bar a pushed page carries: a way back, the page's name, and at most one action.
// The screens reached from a tab keep the collapsing large title; a page you arrive at
// from another page gets this instead, so the two are never confused.
export function Toolbar({ title, onBack, action, sub }) {
  return (
    <div className="ax-pushedbar">
      <button type="button" className="ax-pushedbar__back" onClick={onBack}>
        <Icon name="chevronLeft" />
        <span>Back</span>
      </button>
      <div className="ax-pushedbar__title">
        <span>{title}</span>
        {sub ? <small>{sub}</small> : null}
      </div>
      <div className="ax-pushedbar__action">{action}</div>
    </div>
  )
}

/* ------------------------------------------------------------ ActionSheet -- */
// A sheet of actions for one thing, each row a sentence, with Cancel last and apart.
// The same component on the desktop reads as a menu of the same actions.
export function ActionSheet({ title, items, onPick, onCancel, inline }) {
  const body = (
    <div className={'ax-actionsheet__panel' + (inline ? ' is-inline' : '')}>
      {title ? <p className="ax-actionsheet__title">{title}</p> : null}
      <div className="ax-actionsheet__list">
        {items.map(it => (
          <button key={it.value ?? it.label} type="button" disabled={it.disabled}
            className={'ax-actionsheet__item' + (it.tone === 'destructive' ? ' is-destructive' : '')}
            onClick={() => onPick?.(it.value ?? it.label)}>
            {it.icon ? <Icon name={it.icon} /> : null}
            <span>{it.label}</span>
          </button>
        ))}
      </div>
      {onCancel ? <button type="button" className="ax-actionsheet__cancel" onClick={onCancel}>Cancel</button> : null}
    </div>
  )
  if (inline) return <div className="ax-actionsheet is-inline">{body}</div>
  return (
    <div className="ax-actionsheet">
      <div className="ax-actionsheet__scrim" onClick={onCancel} />
      {body}
    </div>
  )
}

/* ---------------------------------------------------------------- SetRow --- */
// One set in a workout: which set it is, what was lifted, and whether it is done. The
// number is the rail; the weight and reps are the data; the circle is the one control.
export function SetRow({ index, weight, reps, unit = 'kg', done, onToggle, note }) {
  return (
    <div className={'ax-setrow' + (done ? ' is-done' : '')}>
      <span className="ax-setrow__index">{index}</span>
      <button type="button" className="ax-setrow__data" onClick={onToggle}>
        <span className="ax-setrow__weight">{weight}<small>{unit}</small></span>
        <span className="ax-setrow__times">×</span>
        <span className="ax-setrow__reps">{reps}</span>
        {note ? <span className="ax-setrow__note">{note}</span> : null}
      </button>
      <button type="button" className={'ax-setrow__check' + (done ? ' is-on' : '')} onClick={onToggle}
        aria-pressed={done ? 'true' : 'false'} aria-label={done ? 'Set done' : 'Mark set done'}>
        <Icon name="check" />
      </button>
    </div>
  )
}

/* ----------------------------------------------------------- WorkoutCard --- */
// A workout as it appears in a list: its name, the line that says what it is, how far
// through it you are, and the one action.
export function WorkoutCard({ title, meta, progress, action = 'Start', onAction, glyph = 'dumbbell' }) {
  return (
    <div className="ax-workoutcard">
      <span className="ax-workoutcard__glyph"><Icon name={glyph} /></span>
      <div className="ax-workoutcard__text">
        <span className="ax-workoutcard__title">{title}</span>
        <span className="ax-workoutcard__meta">{meta}</span>
        {progress != null ? <span className="ax-workoutcard__bar"><Bar value={progress} label={title} /></span> : null}
      </div>
      {onAction ? <Button variant="prominent" size="small" onClick={onAction}>{action}</Button> : null}
    </div>
  )
}

/* ------------------------------------------------------------- RestTimer --- */
// The rest between sets: the time left is the biggest thing on the screen, and the two
// things you might do about it are under it. `progress` is 0 to 1 of the rest spent.
export function RestTimer({ remaining, progress = 0, onAdd, onSkip, label = 'Rest' }) {
  const m = Math.floor(Math.max(0, remaining) / 60)
  const s = Math.max(0, remaining) % 60
  const time = m + ':' + String(s).padStart(2, '0')
  return (
    <div className="ax-resttimer">
      <span className="ax-resttimer__label">{label}</span>
      <span className="ax-resttimer__time" role="timer">{time}</span>
      <span className="ax-resttimer__bar"><Bar value={progress} label={label} /></span>
      <div className="ax-resttimer__actions">
        {onAdd ? <Button variant="bordered" size="small" onClick={onAdd}>+15s</Button> : null}
        {onSkip ? <Button variant="bordered" size="small" onClick={onSkip}>Skip</Button> : null}
      </div>
    </div>
  )
}
