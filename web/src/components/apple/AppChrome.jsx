import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../../store/useStore.js'
import { t } from '../../lib/i18n.js'
import Icon from '../Icon.jsx'
import { useStartWorkout } from '../TabBar.jsx'
import { useConnectionTrouble } from '../SyncBanner.jsx'

// macOS 27 chrome: an edge-to-edge sidebar with coloured icons, and one uniform
// toolbar across the top of the content. Rendered only when the window is wide
// enough to be a Mac window; the phone keeps the tab bar (system.css hides the
// bar at the same breakpoint, and nothing here renders in a narrow window).
//
// The destinations are the app's own: the four sections the tab bar carries, and
// Settings, which the phone reaches from the gear on Home.
const SECTIONS = [
  { path: '/home', key: 'home', icon: 'house', label: 'Today', tint: 'var(--blue)' },
  { path: '/plan', key: 'plan', icon: 'dumbbell', label: 'Train', tint: 'var(--red)' },
  { path: '/stats', key: 'stats', icon: 'chart', label: 'Progress', tint: 'var(--green)' },
  { path: '/library', key: 'library', icon: 'list', label: 'Library', tint: 'var(--orange)' },
  { path: '/search', key: 'search', icon: 'magnifier', label: 'Search', tint: 'var(--teal)' },
]

// Screens opened from a section light that section, exactly as the tab bar does.
const PARENT = {
  history: 'stats', 'structural-balance': 'stats', tools: 'stats', 'progress-photos': 'stats',
  measurements: 'stats', settings: 'home', checkin: 'home', muscles: 'library', trainer: 'home',
  workout: 'home', activities: 'stats', gear: 'stats', goals: 'stats', health: 'stats',
}

const TITLES = {
  home: 'Today', plan: 'Train', stats: 'Progress', library: 'Library', search: 'Search', settings: 'Settings',
  history: 'History', workout: 'Workout', activities: 'Activities', gear: 'Gear', goals: 'Goals',
  health: 'Health', checkin: 'Check-in', measurements: 'Measurements', muscles: 'Muscles',
  journal: 'Journal', record: 'Record', community: 'Community', coach: 'Coach', admin: 'Admin',
  kit: 'Kit',   // the component gallery, reachable only with ?kit
}

function useMediaQuery(query) {
  const read = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false)
  const [matches, setMatches] = useState(read)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia(query)
    const on = () => setMatches(mq.matches)
    on()
    if (mq.addEventListener) mq.addEventListener('change', on)
    else if (mq.addListener) mq.addListener(on)
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', on)
      else if (mq.removeListener) mq.removeListener(on)
    }
  }, [query])
  return matches
}

export default function AppChrome({ onStart, onPick }) {
  const wide = useMediaQuery('(min-width: 1024px)')
  const nav = useNavigate()
  const loc = useLocation()
  const S = useStore(s => s.S)
  const user = useStore(s => s.user)
  const isGuest = useStore(s => s.isGuest())
  const trouble = useConnectionTrouble()
  // The same start the tab bar's centre button performs, long press included.
  const startWorkout = useStartWorkout({ onStart, onPick })

  if (!wide) return null
  if (!user && !isGuest) return null

  const cur = loc.pathname.split('/')[1] || 'home'
  const parent = cur === 'muscles' && loc.state?.from === '/stats' ? 'stats' : PARENT[cur]
  const on = key => cur === key || parent === key
  const title = TITLES[cur] || 'Home'
  const go = path => { if (loc.pathname !== path) nav(path) }

  return (
    <>
      <aside className="ax-sidebar" aria-label={t('Sections')}>
        {SECTIONS.map(s => (
          <button key={s.key} className="ax-sidebar-item" aria-current={on(s.key) ? 'page' : undefined}
            onClick={() => go(s.path)} data-tour={'tab-' + s.key}>
            <Icon name={s.icon} style={on(s.key) ? undefined : { color: s.tint }} />
            <span>{t(s.label)}</span>
          </button>
        ))}
        <div className="ax-sidebar-foot">
          <button className="ax-sidebar-item" aria-current={on('settings') ? 'page' : undefined} onClick={() => go('/settings')}>
            <Icon name="gear" style={on('settings') ? undefined : { color: 'var(--grey)' }} />
            <span>{t('Settings')}</span>
            {trouble && <span className="tab-dot" aria-hidden="true" />}
          </button>
        </div>
      </aside>
      <div className="ax-toolbar">
        <span className="ax-toolbar-title">{t(title)}</span>
        <div className="ax-toolbar-actions">
          <button className="ax-btn primary" onClick={startWorkout}>
            <Icon name="play" style={{ fontSize: 13 }} />
            {S.active ? t('Resume') : t('Start')}
          </button>
        </div>
      </div>
    </>
  )
}
