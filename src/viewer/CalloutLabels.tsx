import type { Ref } from 'react'
import type { Callout, CalloutTarget } from '../callouts'
import { hasSide } from '../places'
import type { ShownCallout } from './Callouts'
import type { Part } from './Mannequin'

// How far the leader line runs level from the label before it heads for its point (pixels).
const KNEE = 20

type Props = {
  ref: Ref<HTMLDivElement>
  hidden: boolean
  callouts: Callout[]
  // Where they are, from CalloutAnchors; labels of an earlier view are skipped.
  placed: ShownCallout[]
  hovered: Part | null
  onHoverArea: (part: Part | null) => void
  onOpen: (target: CalloutTarget) => void
}

export function CalloutLabels({ ref, hidden, callouts, placed, hovered, onHoverArea, onOpen }: Props) {
  const shown = placed.flatMap((place) => {
    const callout = callouts.find((c) => c.id === place.id)
    return callout ? [{ ...place, ...callout }] : []
  })
  // The whole-body figure's labels are its navigation. Over the anatomy they repeat what the panel
  // lists, so the keyboard and screen readers use the panel.
  const isNavigation = callouts[0]?.tone === 'area'

  return (
    <div ref={ref} className="callouts" hidden={hidden} {...(isNavigation ? { role: 'group', 'aria-label': 'Kehon osat' } : { 'aria-hidden': true })}>
      {shown.map(({ id, label, tone, step, side, x, y, labelX, labelY, behind, opens }) => {
        const area = opens?.kind === 'area' ? opens : null
        const isHovered = !!area && hovered?.area === area.area && (hovered.side === area.side || !hasSide(area.area))
        const text = (
          <>
            {step && <span className="callout-step">{step}</span>}
            <span className="callout-text">
              <span>{label}</span>
            </span>
          </>
        )
        const shared = { className: 'callout-label', style: { left: labelX, top: labelY } }
        const knee = side === 'left' ? Math.min(labelX + KNEE, Math.max(x, labelX)) : Math.max(labelX - KNEE, Math.min(x, labelX))
        return (
          <div key={id} className="callout" data-side={side} data-tone={tone} data-hovered={isHovered || undefined}>
            <svg aria-hidden="true">
              <polyline points={`${labelX},${labelY} ${knee},${labelY} ${x},${y}`} strokeDasharray={behind ? '2 5' : undefined} />
            </svg>
            <span className="callout-point" style={{ left: x, top: y }} />
            {opens ? (
              <button
                type="button"
                {...shared}
                tabIndex={isNavigation ? undefined : -1}
                onClick={() => onOpen(opens)}
                onPointerEnter={() => area && onHoverArea({ area: area.area, side: area.side })}
                onPointerLeave={() => area && onHoverArea(null)}
              >
                {text}
              </button>
            ) : (
              <span {...shared}>{text}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
