// Universal search: one control, the same on every page.
//
// The owner's shape for it (16 Dec): a magnifier in the header, on every page including
// Home, that expands into a full-width field when tapped and collapses when dismissed.
// Not a tab, and not a permanent field on Home: the same single control everywhere, and
// Home keeps its vertical space.
//
// The field and the results live together here, so every entry point shows the same three
// groups in the same order: exercises, routines, activities.

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { allExercises } from '../lib/exercises.ts'
import { searchWithBrands } from '../lib/brand-search.js'
import { activitiesOf, SPORT_LABEL } from '../lib/activities.js'
import { effectiveRoutines } from '../lib/history.ts'
import { todayISO } from '../lib/format.ts'
import { MUSCLE_NAME } from '../lib/muscles.ts'
import { t, exerciseNameFor } from '../lib/i18n.js'
import { exerciseDetailSheet } from '../sheets.jsx'
import { activitySheet } from './ActivitySheet.jsx'
import Icon from './Icon.jsx'
import { Empty, Group, Row, SearchField } from '../apple/components.jsx'

const CAP = 20

/** The magnifier every header carries. It owns the open state, so the behaviour is one
 *  component rather than one per page: tap to expand, Cancel or Escape to collapse. */
export function SearchIconButton({ className = 'iconbtn' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}
        aria-label={t('Search')} title={t('Search')} aria-haspopup="dialog" aria-expanded={open}>
        <Icon name="magnifier" />
      </button>
      {open ? <SearchOverlay onClose={() => setOpen(false)} /> : null}
    </>
  )
}

export function SearchOverlay({ onClose }) {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const [q, setQ] = useState('')

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const exercises = useMemo(() => allExercises(S), [S])
  const routines = useMemo(() => effectiveRoutines(S, todayISO()), [S])
  const activities = useMemo(() => activitiesOf(S), [S])

  const term = q.trim().toLowerCase()
  const found = useMemo(() => {
    if (term.length < 1) return null
    const ex = searchWithBrands(exercises, S, q).slice(0, CAP)
    const ro = routines.filter(r => (r.name || '').toLowerCase().includes(term)).slice(0, 6)
    const ac = activities.filter(a => {
      const name = (a.title || t(SPORT_LABEL[a.sport] || a.sport) || '').toLowerCase()
      return name.includes(term) || String(a.sport).toLowerCase().includes(term)
    }).slice(0, 6)
    return { ex, ro, ac }
  }, [term, q, exercises, routines, activities, S])

  const none = found && !found.ex.length && !found.ro.length && !found.ac.length
  const done = fn => () => { onClose(); fn() }

  // Portalled to the body: the header it is opened from is a glass bar with its own
  // stacking context, and a fixed overlay inside it would be trapped in that bar.
  return createPortal(
    <div className="ax-searchoverlay" role="dialog" aria-modal="true" aria-label={t('Search')}>
      <div className="ax-searchbar">
        <SearchField value={q} onChange={setQ} placeholder={t('Exercises, routines, activities')} label={t('Search')} autoFocus />
        <button type="button" className="ax-searchbar__cancel" onClick={onClose}>{t('Cancel')}</button>
      </div>
      <div className="ax-searchoverlay__body">
        {!found ? (
          <Empty icon="magnifier" title={t('Search everything')} body={t('An exercise, a routine, or an activity you logged.')} />
        ) : none ? (
          <Empty icon="magnifier" title={t('Nothing found')} body={t('No exercise, routine or activity matches “{0}”.', q.trim())} />
        ) : (
          <>
            {found.ex.length ? (
              <Group title={t('Exercises')}>
                {found.ex.map(e => (
                  <Row key={e.id} title={exerciseNameFor(e)} subtitle={t(MUSCLE_NAME[e.tg] || e.tg || e.bp)} accessory="chevron"
                    onClick={done(() => exerciseDetailSheet(e))} />
                ))}
              </Group>
            ) : null}
            {found.ro.length ? (
              <Group title={t('Routines')}>
                {found.ro.map(r => (
                  <Row key={r.id} icon="calendar" glyphTone="soft" title={r.name} subtitle={t('{0} exercises', (r.ex || []).length)} accessory="chevron"
                    onClick={done(() => nav('/plan/r/' + r.id))} />
                ))}
              </Group>
            ) : null}
            {found.ac.length ? (
              <Group title={t('Activities')}>
                {found.ac.map(a => (
                  <Row key={a.id} icon="figureRun" glyphTone="soft" title={a.title || t(SPORT_LABEL[a.sport] || a.sport)} subtitle={a.d} accessory="chevron"
                    onClick={done(() => activitySheet({ id: a.id }))} />
                ))}
              </Group>
            ) : null}
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
