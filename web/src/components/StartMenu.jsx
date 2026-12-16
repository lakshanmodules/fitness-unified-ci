// The Start menu: what the middle control of the tab bar opens.
//
// The owner's shape for it: Start is one control in the middle of the bar, and tapping it
// asks which kind of session this is — a workout from the plan, or an activity to record
// or log (walk, run, ride, swim, hike, anything else). The two are different things in
// this app: a workout is sets and reps on a routine, an activity is time and distance.
//
// Long-pressing Start still goes straight to the workout picker, so the common case does
// not need the extra tap.

import { useState } from 'react'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { activitySheet } from './ActivitySheet.jsx'
import Icon from './Icon.jsx'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { effectiveRoutineIds, effectiveRoutines } from '../lib/history.ts'
import { todayISO } from '../lib/format.ts'
import { planDoneOn } from '../lib/today-done.js'
import { dayApart, nextSessionIds } from '../lib/day-sessions.js'
import { Row } from '../apple/components.jsx'

// The activities the app can record with the phone's own GPS. Swim is logged rather than
// recorded, and everything else goes through the manual logger, which knows every sport.
const RECORDABLE = [
  { key: 'walk', label: 'Walk', icon: 'figureRun' },
  { key: 'run', label: 'Run', icon: 'figureRun' },
  { key: 'ride', label: 'Ride', icon: 'bike' },
  { key: 'hike', label: 'Hike', icon: 'stairs' },
]

// The rules Start always had, now behind the menu's Workout row: today's plan, else the
// picker, else the workout screen.
function useStartWorkoutNow({ onStart, onPick }) {
  const nav = useNavigate()
  return () => {
    const S = useStore.getState().S
    if (!S.active) {
      if (S.startPick === 'ask' && onPick) { onPick(); return }
      if (dayApart(S, todayISO())) {
        const ids = nextSessionIds(S, todayISO())
        if (ids) { onStart(ids); return }
      } else if (planDoneOn(S, todayISO())) { if (onPick) { onPick(); return } }
      else if (effectiveRoutines(S, todayISO()).some(r => r.ex.length)) { onStart(effectiveRoutineIds(S, todayISO())); return }
    }
    nav('/workout')
  }
}

export const startMenuSheet = ({ onStart, onPick } = {}) =>
  useUI.getState().openSheet(close => <StartMenu close={close} onStart={onStart} onPick={onPick} />)

function StartMenu({ close, onStart, onPick }) {
  const nav = useNavigate()
  const [step, setStep] = useState('menu')
  const startNow = useStartWorkoutNow({ onStart, onPick })

  const workout = () => { close(); startNow() }
  const pick = () => { close(); onPick?.() }
  const record = sport => { close(); nav('/record?sport=' + sport) }
  const log = sport => { close(); activitySheet(sport ? { sport } : {}) }

  return (
    <div className="ax-startmenu">
      {step === 'menu' ? (
        <>
          <p className="ax-startmenu__title">{t('Start')}</p>
          <button type="button" className="ax-startmenu__choice" onClick={workout}>
            <span className="ax-startmenu__glyph"><Icon name="dumbbell" /></span>
            <span className="ax-startmenu__text">
              <b>{t('Workout')}</b>
              <small>{t('Sets and reps, from your plan')}</small>
            </span>
            <Icon name="chevronRight" className="ax-startmenu__chevron" />
          </button>
          <button type="button" className="ax-startmenu__choice" onClick={() => setStep('activity')}>
            <span className="ax-startmenu__glyph ax-startmenu__glyph--alt"><Icon name="figureRun" /></span>
            <span className="ax-startmenu__text">
              <b>{t('Activity')}</b>
              <small>{t('Walk, run, ride, swim, hike')}</small>
            </span>
            <Icon name="chevronRight" className="ax-startmenu__chevron" />
          </button>
          <button type="button" className="ax-startmenu__more" onClick={pick}>{t('Choose a workout instead')}</button>
        </>
      ) : (
        <>
          <p className="ax-startmenu__title">{t('Activity')}</p>
          <div className="ax-startmenu__list">
            {RECORDABLE.map(a => (
              <Row key={a.key} icon={a.icon} glyphTone="soft" title={t(a.label)} accessory="chevron" onClick={() => record(a.key)} />
            ))}
            <Row icon="figureStrength" glyphTone="soft" title={t('Swim')} accessory="chevron" onClick={() => log('swim')} />
            <Row icon="plus" glyphTone="soft" title={t('Other activity')} subtitle={t('Log it by hand')} accessory="chevron" onClick={() => log(null)} />
          </div>
          <button type="button" className="ax-startmenu__more" onClick={() => setStep('menu')}>{t('Back')}</button>
        </>
      )}
    </div>
  )
}
