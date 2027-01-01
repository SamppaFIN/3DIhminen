// Makes one even surface of the skin regions, for extract-skin.mjs. In the source each region is a thin
// closed slab: an outer face, an inner face and walls around the edge, and up close the gaps between
// the slabs show as lines. Only the outer faces are kept. The regions are simplified one by one, so
// their edges no longer meet, and each has its own surface direction at the edge: every edge vertex
// moves halfway to the edges next to it and takes the mean of their directions. The regions stay
// separate, as the app picks the body area by region.

import { clearNodeTransform, compactPrimitive, dequantize } from '@gltf-transform/functions'

// Edges closer than this (metres) belong together, if their surfaces face roughly the same way.
const REACH = 0.0015
const MIN_ALIGNMENT = 0.2

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1))
const mix = (a, b, t) => add(scale(a, 1 - t), scale(b, t))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const placeKey = (p) => p.map((v) => Math.round(v * 1e6)).join()

// Gives the region its own mesh in its group's coordinates: the left and right regions share one that
// the node mirrors.
function ownMesh(node) {
  const mesh = node.getMesh().clone()
  for (const primitive of mesh.listPrimitives()) {
    const own = primitive.clone()
    own.setIndices(own.getIndices().clone())
    for (const semantic of own.listSemantics()) own.setAttribute(semantic, own.getAttribute(semantic).clone())
    own.setAttribute('TEXCOORD_0', null) // The skin has no texture.
    mesh.removePrimitive(primitive).addPrimitive(own)
  }
  node.setMesh(mesh)
  clearNodeTransform(node)
}

function readRegion(node) {
  const primitive = node.getMesh().listPrimitives()[0]
  const position = primitive.getAttribute('POSITION')
  const normal = primitive.getAttribute('NORMAL')
  const points = Array.from({ length: position.getCount() }, (_, i) => position.getElement(i, []))
  const normals = Array.from({ length: normal.getCount() }, (_, i) => unit(normal.getElement(i, [])))
  const index = primitive.getIndices().getArray()
  const triangles = Array.from({ length: index.length / 3 }, (_, i) => [...index.slice(i * 3, i * 3 + 3)])
  const box = [0, 1, 2].map((i) => [Math.min(...points.map((p) => p[i])) - REACH, Math.max(...points.map((p) => p[i])) + REACH])
  return { primitive, position, normal, points, normals, keys: points.map(placeKey), triangles, box }
}

// The parts of a region that share no vertices: the slab's vertices are doubled at its sharp edges, so
// its two faces and its walls are parts of their own.
function partsOf(region) {
  const parent = region.points.map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (const [a, b, c] of region.triangles) {
    parent[find(a)] = find(b)
    parent[find(b)] = find(c)
  }
  return [...Map.groupBy(region.triangles, ([a]) => find(a)).values()]
}

// Whether a ray gets out of the body without meeting any surface.
function isFree(regions, from, direction) {
  for (const { box, points, triangles } of regions) {
    let near = 0
    let far = Infinity
    for (let i = 0; i < 3; i++) {
      const [t1, t2] = box[i].map((side) => (side - from[i]) / direction[i])
      near = Math.max(near, Math.min(t1, t2))
      far = Math.min(far, Math.max(t1, t2))
    }
    if (near > far) continue
    for (const [a, b, c] of triangles) {
      const e1 = sub(points[b], points[a])
      const e2 = sub(points[c], points[a])
      const p = cross(direction, e2)
      const size = dot(e1, p)
      if (Math.abs(size) < 1e-14) continue
      const to = sub(from, points[a])
      const u = dot(to, p) / size
      if (u < 0 || u > 1) continue
      const q = cross(to, e1)
      const v = dot(direction, q) / size
      if (v < 0 || u + v > 1) continue
      if (dot(e2, q) / size > 0) return false
    }
  }
  return true
}

// The outer face is open to the outside. The inner face and the walls see out only through small gaps,
// or not at all.
const DIRECTIONS = Array.from({ length: 40 }, (_, i) => {
  const y = 0.97 - (i * 1.94) / 39
  const turn = i * 2.39996 + 0.1
  return [Math.sqrt(1 - y * y) * Math.cos(turn), y, Math.sqrt(1 - y * y) * Math.sin(turn)]
})
const SAMPLES = 9
const OPEN = 0.1

function openShare(regions, region, part) {
  let free = 0
  let tried = 0
  const step = Math.max(1, Math.floor(part.length / SAMPLES))
  for (let i = 0; i < part.length; i += step) {
    const [a, b, c] = part[i].map((v) => region.points[v])
    const facing = unit(cross(sub(b, a), sub(c, a)))
    const from = add(scale(add(add(a, b), c), 1 / 3), scale(facing, 0.0001))
    for (const direction of DIRECTIONS) {
      if (dot(direction, facing) < 0.2) continue
      tried++
      if (isFree(regions, from, direction)) free++
    }
  }
  return free / tried
}

// The sides that only one triangle has.
function edgeOf({ keys, triangles }) {
  const sides = new Map()
  for (const [a, b, c] of triangles) {
    for (const side of [[a, b], [b, c], [c, a]]) {
      const key = side.map((i) => keys[i]).sort().join('|')
      sides.set(key, sides.has(key) ? null : side)
    }
  }
  return [...sides.values()].filter(Boolean)
}

// The point of the region's edge nearest to `point`, with the surface's direction there.
function nearestOnEdge(region, point, direction) {
  let best = null
  let bestDistance = REACH
  for (const [a, b] of region.edge) {
    const along = sub(region.points[b], region.points[a])
    const t = Math.min(1, Math.max(0, dot(sub(point, region.points[a]), along) / (dot(along, along) || 1)))
    const at = add(region.points[a], scale(along, t))
    const distance = Math.hypot(...sub(at, point))
    if (distance >= bestDistance) continue
    const normal = unit(mix(region.normals[a], region.normals[b], t))
    if (dot(normal, direction) < MIN_ALIGNMENT) continue
    best = { at, normal }
    bestDistance = distance
  }
  return best
}

export async function makeSkinSurface(doc) {
  await doc.transform(dequantize())
  const nodes = doc.getRoot().listScenes()[0].listChildren().find((group) => group.getName() === 'Skin').listChildren()
  nodes.forEach(ownMesh)
  const regions = nodes.map(readRegion)

  const before = regions.reduce((sum, { triangles }) => sum + triangles.length, 0)
  const outer = regions.map((region) => {
    const parts = partsOf(region)
    const kept = parts.filter((part) => openShare(regions, region, part) >= OPEN)
    // The deepest folds of the ear are not open either: kept whole.
    return kept.length > 0 ? kept.flat() : region.triangles
  })
  regions.forEach((region, r) => {
    region.triangles = outer[r]
    region.edge = edgeOf(region)
  })
  const after = regions.reduce((sum, { triangles }) => sum + triangles.length, 0)

  let joined = 0
  // Worked out from the untouched edges first and written after, so the order does not matter.
  const moved = regions.map((region, r) => {
    const near = regions.filter((other, o) => o !== r && other.box.every(([min, max], i) => min < region.box[i][1] && region.box[i][0] < max))
    const result = new Map()
    for (const i of new Set(region.edge.flat())) {
      const found = near.map((other) => nearestOnEdge(other, region.points[i], region.normals[i])).filter(Boolean)
      if (found.length === 0) continue
      const at = scale(found.reduce((sum, f) => add(sum, f.at), region.points[i]), 1 / (found.length + 1))
      const normal = unit(found.reduce((sum, f) => add(sum, f.normal), region.normals[i]))
      result.set(region.keys[i], { at, normal })
    }
    joined += result.size
    return result
  })
  regions.forEach((region, r) => {
    region.keys.forEach((key, i) => {
      const to = moved[r].get(key)
      if (!to) return
      region.position.setElement(i, to.at)
      region.normal.setElement(i, to.normal)
    })
    region.primitive.getIndices().setArray(new Uint16Array(region.triangles.flat()))
    compactPrimitive(region.primitive)
  })
  const edges = regions.reduce((sum, { edge }) => sum + new Set(edge.flat()).size, 0)
  console.log(`Kept ${after} of ${before} triangles; joined ${joined} of ${edges} edge vertices`)
}
