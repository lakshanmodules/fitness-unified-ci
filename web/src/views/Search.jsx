// Search: one field over the exercises, the routines and the activities.
//
// It is a tab of its own because the phone has no room for a field in every bar, and
// because finding a thing is a destination, not a mode. The three kinds of result keep
// their own order and their own group, so a name match on an exercise never buries the
// routine you were actually looking for.

import { useEffect, useMemo, useRef, useState } from 'react'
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
import { activitySheet } from '../components/ActivitySheet.jsx'
import Icon from '../components/Icon.jsx'
import { Empty, Group, Row, SearchField } from '../apple/components.jsx'

const CAP = 20

export default function Search() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const [q, setQ] = useState('')
  const field = useRef(null)

  // The tab is a destination, so the field is ready rather than waiting for a second tap.
  useEffect(() => { const id = setTimeout(() => field.current?.focus?.(), 60); return () => clearTimeout(id) }, [])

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

  return (
    <div className="ax-page">
      <h1>{t('Search')}</h1>
      <div ref={field} className="ax-searchwrap">
        <SearchField value={q} onChange={setQ} placeholder={t('Exercises, routines, activities')} label={t('Search')} />
      </div>

      {!found ? (
        <Empty icon="magnifier" title={t('Search everything')} body={t('An exercise, a routine, or an activity you logged.')} />
      ) : none ? (
        <Empty icon="magnifier" title={t('Nothing found')} body={t('No exercise, routine or activity matches “{0}”.', q.trim())} />
      ) : (
        <>
          {found.ex.length ? (
            <Group title={t('Exercises')}>
              {found.ex.map(e => (
                <Row key={e.id} title={exerciseNameFor(e)} subtitle={t(MUSCLE_NAME[e.tg] || e.tg || e.bp)} accessory="chevron" onClick={() => exerciseDetailSheet(e)} />
              ))}
            </Group>
          ) : null}
          {found.ro.length ? (
            <Group title={t('Routines')}>
              {found.ro.map(r => (
                <Row key={r.id} icon="calendar" title={r.name} subtitle={t('{0} exercises', (r.ex || []).length)} accessory="chevron" onClick={() => nav('/plan/r/' + r.id)} />
              ))}
            </Group>
          ) : null}
          {found.ac.length ? (
            <Group title={t('Activities')}>
              {found.ac.map(a => (
                <Row key={a.id} icon="figureRun" title={a.title || t(SPORT_LABEL[a.sport] || a.sport)} subtitle={a.d} accessory="chevron" onClick={() => activitySheet({ id: a.id })} />
              ))}
            </Group>
          ) : null}
        </>
      )}
    </div>
  )
}
