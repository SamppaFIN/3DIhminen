import { CatmullRomCurve3, QuadraticBezierCurve3, Vector3 } from 'three'

// The way from the pain point to its source, drawn on the model (ChainPath.tsx). A chain through
// tendons and fascia follows their tissue: it enters each structure where it is closest to the one
// before it. Referred pain has no tissue link, so its line jumps over the body in an arc instead.

// Metres between the points of a path.
const STEP = 0.012
// A gap between two structures weighs this much more than distance walked along them, so the path
// crosses where they meet, at the nearest such place.
const GAP_WEIGHT = 8
// How far the arc rises from the body, as a share of its length.
const ARC_RISE = 0.45
// How strongly a path is drawn to the tissue instead of the straight line (0 to 1).
const TISSUE_PULL = 0.85
const SMOOTHING = 4

export function nearest(points: Vector3[], to: Vector3): Vector3 {
  let best = points[0]
  let bestSq = Infinity
  for (const p of points) {
    const sq = p.distanceToSquared(to)
    if (sq < bestSq) {
      best = p
      bestSq = sq
    }
  }
  return best
}

export function centroid(points: Vector3[]): Vector3 {
  const sum = new Vector3()
  for (const p of points) sum.add(p)
  return sum.divideScalar(Math.max(points.length, 1))
}

// The point of `a` where it meets `b`, near `from`.
function crossing(a: Vector3[], b: Vector3[], from: Vector3): Vector3 {
  let best = a[0]
  let bestCost = Infinity
  for (const p of a) {
    let gapSq = Infinity
    for (const q of b) gapSq = Math.min(gapSq, p.distanceToSquared(q))
    const cost = Math.sqrt(gapSq) * GAP_WEIGHT + p.distanceTo(from)
    if (cost < bestCost) {
      best = p
      bestCost = cost
    }
  }
  return best
}

// From `from` to `to`, kept close to the tissue.
function along(from: Vector3, to: Vector3, tissue: Vector3[]): Vector3[] {
  const steps = Math.max(2, Math.ceil(from.distanceTo(to) / STEP))
  const points = [from]
  for (let i = 1; i < steps; i++) {
    const straight = from.clone().lerp(to, i / steps)
    points.push(straight.clone().lerp(nearest(tissue, straight), TISSUE_PULL))
  }
  points.push(to)
  return points
}

// Evens out the jumps from one sampled vertex to the next and rounds the corners; the ends stay.
function smooth(points: Vector3[]): Vector3[] {
  let current = points
  for (let round = 0; round < SMOOTHING; round++) {
    current = current.map((p, i) =>
      i === 0 || i === current.length - 1 ? p : p.clone().multiplyScalar(2).add(current[i - 1]).add(current[i + 1]).divideScalar(4),
    )
  }
  return current
}

// One line per step after the pain point. tissues: sampled points of each structure on the chain,
// the source muscle last.
export function tissuePath(pain: Vector3, tissues: Vector3[][]): Vector3[][] {
  const path = [pain]
  // Where each structure's part of the path ends.
  const ends = tissues.map((tissue, i) => {
    if (tissue.length > 0) {
      const from = path.at(-1)!
      const next = tissues[i + 1]
      path.push(...along(from, next?.length ? crossing(tissue, next, from) : nearest(tissue, centroid(tissue)), tissue).slice(1))
    }
    return path.length - 1
  })
  const even = smooth(path)
  return ends.map((end, i) => {
    const part = even.slice(i === 0 ? 0 : ends[i - 1], end + 1)
    return part.length > 1 ? new CatmullRomCurve3(part).getPoints(part.length * 2) : []
  })
}

// normal: the direction out of the body at the pain point.
export function referredPath(pain: Vector3, normal: Vector3, muscle: Vector3[]): Vector3[][] {
  if (muscle.length === 0) return []
  const to = nearest(muscle, centroid(muscle))
  const rise = pain.distanceTo(to) * ARC_RISE
  const top = pain.clone().lerp(to, 0.5).addScaledVector(normal, rise)
  return [new QuadraticBezierCurve3(pain, top, to).getPoints(48)]
}
