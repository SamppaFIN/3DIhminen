// Places the name labels in a column on each side of the model, as in an anatomical atlas: in the
// order of the points they name, without overlaps, and with leader lines that do not cross.

// Most important first: when there is no room for all, the last ones are left out.
export type CalloutPoint = { id: string; x: number; y: number }
export type PlacedCallout = CalloutPoint & { side: 'left' | 'right'; labelY: number }
export type Rect = { left: number; top: number; right: number; bottom: number }

export function placeCallouts(points: CalloutPoint[], rect: Rect, rowHeight: number, maxPerSide = Infinity): PlacedCallout[] {
  const rows = Math.min(maxPerSide, Math.floor((rect.bottom - rect.top) / rowHeight))
  if (rows <= 0) return []
  const kept = points.slice(0, rows * 2).sort((a, b) => a.x - b.x)
  const middle = (rect.left + rect.right) / 2
  // Points left of the middle go left, unless a side is full: then the ones nearest the middle move.
  let split = kept.filter((p) => p.x < middle).length
  split = Math.min(Math.max(split, kept.length - rows), rows)
  return [...column(kept.slice(0, split), 'left', rect, rowHeight), ...column(kept.slice(split), 'right', rect, rowHeight)]
}

function column(points: CalloutPoint[], side: 'left' | 'right', rect: Rect, rowHeight: number): PlacedCallout[] {
  const half = rowHeight / 2
  const placed = points
    .toSorted((a, b) => a.y - b.y)
    .map((p) => ({ ...p, side, labelY: Math.min(Math.max(p.y, rect.top + half), rect.bottom - half) }))
  // Push down past the label above, then back up from the bottom edge.
  for (let i = 1; i < placed.length; i++) placed[i].labelY = Math.max(placed[i].labelY, placed[i - 1].labelY + rowHeight)
  let limit = rect.bottom - half
  for (let i = placed.length - 1; i >= 0; i--) {
    placed[i].labelY = Math.min(placed[i].labelY, limit)
    limit = placed[i].labelY - rowHeight
  }
  return placed
}
