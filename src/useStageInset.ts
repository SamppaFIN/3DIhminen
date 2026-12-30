import { type RefObject, useLayoutEffect, useRef } from 'react'
import { type Inset, NO_INSET } from './viewer/stage'

// The panel floats beside the model on wide screens and covers its lower part on phones.
export const WIDE = '(min-width: 64rem)'
const GAP = 16
// The controls in the phone's upper corner, and the buttons over the panel.
const PHONE_TOP = 60
const PHONE_BUTTONS = 56

// Measures what covers the canvas, for the camera (Viewer.tsx), and tells the CSS how high the panel
// is. A ref: the camera reads it as it moves, and nothing needs to render when it changes.
export function useStageInset(panel: RefObject<HTMLElement | null>, rail: RefObject<HTMLElement | null>): RefObject<Inset> {
  const inset = useRef<Inset>(NO_INSET)

  useLayoutEffect(() => {
    const measure = () => {
      if (!panel.current) return
      const { width, height } = panel.current.getBoundingClientRect()
      const wide = window.matchMedia(WIDE).matches
      const railWidth = wide ? (rail.current?.offsetWidth ?? 0) : 0
      inset.current = wide
        ? { left: railWidth ? railWidth + GAP : 0, right: width + GAP, top: 0, bottom: 0 }
        : { left: 0, right: 0, top: PHONE_TOP, bottom: height + (rail.current ? PHONE_BUTTONS : 0) }
      document.documentElement.style.setProperty('--panel-height', `${wide ? 0 : height}px`)
      document.documentElement.style.setProperty('--stage-shift', `${(inset.current.right - inset.current.left) / 2}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (panel.current) observer.observe(panel.current)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
    // After every render: the rail comes and goes with the view.
  })

  return inset
}
