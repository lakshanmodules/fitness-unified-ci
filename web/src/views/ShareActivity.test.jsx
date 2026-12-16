// @vitest-environment happy-dom
// The activity card editor (#19): FitShare's options, wired to lib/activity-card.js. happy-dom has
// no 2D canvas, so what this pins is the controls and the option state; the drawing itself is
// covered by lib/activity-card.test.js.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ShareActivitySheet, { cardActivity } from './ShareActivity.jsx'
import { DEF, useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'

const ACTIVITY = {
  id: 'a1', activity_type: 'running', name: 'Morning run', start_time: '2026-12-14T06:10:00Z',
  distance_m: 8100, total_elapsed_time_s: 2520, average_hr: 148, max_hr: 171, calories: 512,
  track: [[12.9, 77.5], [12.91, 77.51], [12.92, 77.5]],
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root, original

beforeEach(() => {
  original = useStore.getState()
  useStore.setState({ S: structuredClone(DEF) })
  useUI.setState({ sheets: [], toast: vi.fn() })
  localStorage.clear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => { act(() => root.unmount()); host.remove(); useStore.setState(original) })

const render = async () => {
  await act(async () => root.render(<ShareActivitySheet activity={ACTIVITY} close={vi.fn()} />))
  await act(async () => {})
  return host.textContent
}
const onCard = () => [...host.querySelector('[aria-label="Stats on the card"]').querySelectorAll('button[aria-pressed="true"]')]
  .map(b => b.getAttribute('aria-label'))
const click = async label => {
  const button = [...host.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent || '').trim() === label)
  expect(button, `no button called ${label}`).toBeTruthy()
  await act(async () => button.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}

it('reads an activity from the merged API as the card reads it', () => {
  const card = cardActivity(ACTIVITY)
  expect(card.km).toBeCloseTo(8.1, 3)
  expect(card.durationS).toBe(2520)
  expect(card.avgHr).toBe(148)
  // Endurain says 'running'; the card speaks our own sport ids, so a run gets a run's stats.
  expect(card.sport).toBe('run')
  expect(card.route).toHaveLength(3)
  expect(card.d).toBe('2026-12-14')
})

it('opens with every option FitShare has, and nothing that belongs to #21', async () => {
  const text = await render()
  for (const label of ['Stack', 'Row', 'Card', 'Map']) expect(text).toContain(label)
  for (const label of ['White', 'Black', 'Sport']) expect(text).toContain(label)
  for (const label of ['Off', 'Light', 'Medium', 'Strong']) expect(text).toContain(label)
  for (const label of ['Route', 'Heart rate', 'Splits', 'Date', 'Logo']) expect(text).toContain(label)
  expect(text).toContain('Share')
  // No camera and no effects here: those are #21.
  expect(text.toLowerCase()).not.toContain('camera')
})

it('takes a stat onto the card in the order it is tapped, and off again', async () => {
  await render()
  // A run starts on Auto: distance, time, pace. Steps is off, so it is the first tap.
  await click('Steps')
  await click('Max HR')
  // The chip says where it sits on the card, so the order is visible before sharing.
  expect(onCard()).toContain('Steps, number 6 on the card')
  expect(onCard()).toContain('Max HR, number 7 on the card')
  await click('Steps, number 6 on the card')
  expect(onCard()).toContain('Max HR, number 6 on the card')
  expect(onCard()).not.toContain('Steps, number 6 on the card')
})

it('offers the two story designs beside the card', async () => {
  const text = await render()
  for (const label of ['Card', 'Night', 'Race bib']) expect(text).toContain(label)
  await click('Race bib')
  expect(JSON.parse(localStorage.getItem('og_activity_card')).design).toBe('bib')
})

it('keeps a setup as a look, applies it in one tap, and deletes it', async () => {
  await render()
  await click('Map')
  const field = host.querySelector('input[aria-label="Name this look"]')
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(field, 'Race day')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Save the look')
  expect([...host.querySelectorAll('button')].map(b => b.getAttribute('aria-label'))).toContain('Use the look Race day')
  await click('Card')
  await click('Use the look Race day')
  expect(JSON.parse(localStorage.getItem('og_activity_card')).layout).toBe('map')
  await click('Delete the look Race day')
  expect([...host.querySelectorAll('button')].map(b => b.getAttribute('aria-label'))).not.toContain('Use the look Race day')
})

it('remembers the last setup on the device', async () => {
  await render()
  await click('Map')
  await click('Black')
  const saved = JSON.parse(localStorage.getItem('og_activity_card'))
  expect(saved.layout).toBe('map')
  expect(saved.colour).toBe('black')
})
