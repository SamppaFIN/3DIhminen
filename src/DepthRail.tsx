import type { CSSProperties } from 'react'
import { atDepth, depthOf, type Layer, type LayerVisibility, PEEL_ORDER, reveal } from './viewer/layers'

// The layers of the body from the outside in. The slider peels them one after another, like zooming
// in on the model does; each button switches one layer alone.

const DEPTH_LABELS: [Layer, string][] = [
  ['skin', 'Iho'],
  ['superficial', 'Pinnalliset lihakset'],
  ['deep', 'Syvät lihakset'],
  ['connective', 'Jänteet ja kalvot'],
]
const EXTRA_LABELS: [Layer, string][] = [
  ['vessels', 'Verisuonet'],
  ['nerves', 'Hermot'],
  ['ligaments', 'Nivelsiteet ja limapussit'],
]
const DEPTH_NAMES = ['iho päällimmäisenä', 'pinnalliset lihakset päällimmäisenä', 'syvät lihakset päällimmäisenä', 'jänteet ja kalvot päällimmäisenä', 'vain luut']

type Props = { layers: LayerVisibility; onChange: (layers: LayerVisibility) => void }

export function DepthRail({ layers, onChange }: Props) {
  const depth = depthOf(layers)
  const toggle = ([layer, label]: [Layer, string]) => (
    <button key={layer} type="button" data-layer={layer} aria-pressed={layers[layer]} onClick={() => onChange(layers[layer] ? { ...layers, [layer]: false } : reveal(layers, layer))}>
      {label}
    </button>
  )

  return (
    <div className="rail" role="group" aria-label="Kerrokset">
      <div className="rail-depth">
        <input
          type="range"
          className="rail-slider"
          min={0}
          max={PEEL_ORDER.length}
          step={1}
          value={depth}
          style={{ '--depth': depth / PEEL_ORDER.length } as CSSProperties}
          aria-label="Syvyys"
          aria-valuetext={DEPTH_NAMES[depth]}
          onChange={(event) => onChange(atDepth(layers, Number(event.target.value)))}
        />
        {DEPTH_LABELS.map(toggle)}
        <button type="button" data-layer="bones" onClick={() => onChange(atDepth(layers, PEEL_ORDER.length))}>
          Vain luut
        </button>
      </div>
      <div className="rail-extra">{EXTRA_LABELS.map(toggle)}</div>
    </div>
  )
}
