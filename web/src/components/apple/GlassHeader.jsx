import { useEffect, useState } from 'react'

// A page's navigation bar, the way a system app has one: the bar is always there
// because it carries the trailing action, and it turns into glass only once the
// content has moved underneath it. The large title is part of the content and
// collapses into the bar's inline title as you scroll, so the page is never
// headed twice at once.
//
// iOS 27 / macOS 27. On the Mac (>= 1024px, system.css) the bar stops being a
// bar: the large title becomes the page's own heading and the window's toolbar
// takes over the top of the screen.
export default function GlassHeader({ title, sub, action, deco }) {
  const [collapse, setCollapse] = useState(0)

  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      const y = typeof window === 'undefined' ? 0 : window.scrollY || 0
      // 44px is the height of the bar the title folds into.
      setCollapse(Math.max(0, Math.min(1, (y - 2) / 44)))
    }
    const onScroll = () => {
      if (raf) return
      raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(read) : (read(), 0)
    }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <header className="ax-nav" data-solid={collapse > .06 ? '' : undefined} style={{ '--ax-collapse': collapse }}>
      <div className="ax-nav-bg" aria-hidden="true" />
      {deco ? <div className="ax-deco">{deco}</div> : null}
      <div className="ax-nav-row">
        {/* The compact title repeats the heading below it, so it is not read out twice. */}
        <div className="ax-nav-title" aria-hidden="true">{title}</div>
        <div className="ax-nav-actions">{action}</div>
      </div>
      <div className="ax-large-title">
        <h1>{title}</h1>
        {sub ? <p className="ax-sub">{sub}</p> : null}
      </div>
    </header>
  )
}
