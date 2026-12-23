import { type Camera, type Intersection, type Object3D, Raycaster, Vector2 } from 'three'

// A tap that misses by a few pixels snaps to the nearest surface instead of hitting nothing.
const SNAP_RADII_PX = [6, 12, 18]
const SNAP_SAMPLES = 8

type Size = { width: number; height: number }

// Pain is picked on muscles, tendons and bones: a tap on a vessel, nerve or ligament goes to what lies
// behind it. Zoom peeling (LayerPeel.tsx) likewise looks past them.
const SEE_THROUGH_GROUPS = new Set(['Vessels', 'Nerves', 'Ligaments'])
export function inSeeThroughGroup(object: Object3D | null): boolean {
  for (let node = object; node; node = node.parent) if (SEE_THROUGH_GROUPS.has(node.userData.name)) return true
  return false
}

// The vessel, nerve or ligament at the pixel, if one is the first thing there (hidden layers are not
// hit): the name of its part in the Vessels, Nerves or Ligaments group.
export function pickLayerPart(camera: Camera, root: Object3D, pixel: { x: number; y: number }, size: Size): string | undefined {
  const raycaster = new Raycaster()
  raycaster.setFromCamera(new Vector2((pixel.x / size.width) * 2 - 1, -(pixel.y / size.height) * 2 + 1), camera)
  const first = raycaster.intersectObject(root, true)[0]?.object
  for (let node = first ?? null; node?.parent; node = node.parent) {
    if (SEE_THROUGH_GROUPS.has(node.parent.userData.name)) return node.userData.name
  }
  return undefined
}

export function pickSurface(
  camera: Camera,
  root: Object3D,
  pixel: { x: number; y: number },
  size: Size,
): Intersection | undefined {
  const raycaster = new Raycaster()
  const ndc = new Vector2()
  const cast = (x: number, y: number) => {
    raycaster.setFromCamera(ndc.set((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1), camera)
    return raycaster.intersectObject(root, true).find((hit) => !inSeeThroughGroup(hit.object))
  }

  const direct = cast(pixel.x, pixel.y)
  if (direct) return direct

  for (const radius of SNAP_RADII_PX) {
    const hits: Intersection[] = []
    for (let i = 0; i < SNAP_SAMPLES; i++) {
      const angle = (i / SNAP_SAMPLES) * 2 * Math.PI
      const hit = cast(pixel.x + radius * Math.cos(angle), pixel.y + radius * Math.sin(angle))
      if (hit) hits.push(hit)
    }
    if (hits.length > 0) return hits.reduce((a, b) => (a.distance <= b.distance ? a : b))
  }
  return undefined
}
