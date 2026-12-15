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
export function Row({ icon, tint, title, subtitle, value, accessory, onClick, children, disabled }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'ax-row' + (onClick ? ' ax-row--tappable' : '')} onClick={onClick} disabled={onClick ? disabled : undefined} type={onClick ? 'button' : undefined}>
      {icon ? <span className="ax-row__glyph" style={tint ? { background: tint } : undefined} aria-hidden="true"><Icon name={icon} /></span> : null}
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
export function SearchField({ value, onChange, placeholder = 'Search', label }) {
  return (
    <label className="ax-search">
      <Icon name="magnifier" className="ax-search__icon" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder} />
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
