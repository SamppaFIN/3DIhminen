import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { type RefObject, useMemo, useRef } from 'react'
import { type Camera, Matrix4, type Object3D, Vector3 } from 'three'
import type { Callout } from '../callouts'
import { hasSide } from '../places'
import { type CalloutPoint, placeCallouts, type PlacedCallout } from './calloutLayout'
import type { Side } from './mirror'
import { type Sample, sampleAttachments, sampleParts, sampleSkin } from './samples'
import type { Inset } from './stage'

// Name labels tied to the model by leader lines, as in an anatomical atlas. They step aside while
// the camera moves and come back, placed afresh, when it rests: labels that chase a turning model
// cannot be read or hit. This component runs inside the canvas and finds the points; CalloutLabels
// draws them over it.

const REST_MS = 140
const STILL = 1e-4
export const ROW_HEIGHT = 44
// A name that wraps to more than two lines needs a taller row: the rest of them get it too.
const LINE_HEIGHT = 20
const LABEL_PADDING = 32
const STEP_WIDTH = 34
const EDGE = 12
// A structure's label points at the part of it that faces the camera, as near its middle as possible;
// when more than this share of it faces away (the back of the body seen from the front), it lies
// behind the rest, and the label points through to its middle.
const MOSTLY = 0.96

// On wide screens the columns stay this near the model (pixels from the middle).
const MAX_REACH = 380

// labelX: the edge of the label that its line leaves from. behind: the point faces away from the
// camera, so its line is dashed.
export type ShownCallout = PlacedCallout & { labelX: number; behind: boolean }

type Found = { x: number; y: number; behind: boolean }

// The sample to point at, in pixels, or null when none is in the free part of the view.
function target(samples: Sample[], camera: Camera, size: { width: number; height: number }, free: { left: number; top: number; right: number; bottom: number }): Found | null {
  const projected = new Vector3()
  const toCamera = new Vector3()
  const seen: Found[] = []
  for (const { point, normal } of samples) {
    projected.copy(point).project(camera)
    if (projected.z > 1) continue
    const x = ((projected.x + 1) / 2) * size.width
    const y = ((1 - projected.y) / 2) * size.height
    if (x < free.left || x > free.right || y < free.top || y > free.bottom) continue
    seen.push({ x, y, behind: toCamera.copy(camera.position).sub(point).dot(normal) <= 0 })
  }
  if (seen.length === 0) return null
  const middle = { x: seen.reduce((sum, p) => sum + p.x, 0) / seen.length, y: seen.reduce((sum, p) => sum + p.y, 0) / seen.length }
  const cost = (p: Found) => Math.hypot(p.x - middle.x, p.y - middle.y)
  const facing = seen.filter((p) => !p.behind)
  const candidates = facing.length < seen.length * (1 - MOSTLY) ? seen.filter((p) => p.behind) : facing
  return candidates.reduce((a, b) => (cost(b) < cost(a) ? b : a))
}

// How many lines the longest of the names wraps to in a label this wide.
function longestWrap(callouts: Callout[], width: number, font: string): number {
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return 1
  context.font = font
  const lines = ({ label, step }: Callout) => {
    const room = width - LABEL_PADDING - (step ? STEP_WIDTH : 0)
    let count = 1
    let line = ''
    for (const word of label.split(' ')) {
      const longer = line ? `${line} ${word}` : word
      if (line && context.measureText(longer).width > room) {
        count++
        line = word
      } else line = longer
    }
    return count
  }
  return Math.max(1, ...callouts.map(lines))
}

type Props = {
  root: Object3D
  // Null until they are loaded.
  attachments: Object3D | null
  skinUrl: string
  callouts: Callout[]
  // The points of the chain's steps, for its labels (chainPath.ts).
  chainPoints: (Vector3 | null)[]
  side: Side
  inset: RefObject<Inset>
  maxPerSide: number
  labelWidth: number
  // The labels' element: its data-moving hides them without a render.
  overlay: RefObject<HTMLElement | null>
  onPlace: (placed: ShownCallout[]) => void
}

export function CalloutAnchors({ root, attachments, skinUrl, callouts, chainPoints, side, inset, maxPerSide, labelWidth, overlay, onPlace }: Props) {
  const { scene: skin } = useGLTF(skinUrl)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const last = useRef({ view: new Matrix4(), projection: new Matrix4(), movedAt: 0, placedFor: null as unknown })

  const samples = useMemo(
    () =>
      callouts.map(({ anchor }): Sample[] => {
        if ('point' in anchor) return [{ point: anchor.point, normal: anchor.normal }]
        if ('step' in anchor) {
          const point = chainPoints[anchor.step]
          return point ? [{ point, normal: camera.position.clone().sub(point) }] : []
        }
        if ('area' in anchor) return sampleSkin(skin, anchor.area, anchor.side, hasSide(anchor.area))
        if ('attachment' in anchor) return !attachments ? [] : sampleAttachments(attachments, anchor.meshes, anchor.attachment, side)
        return sampleParts(root, anchor.meshes, side)
      }),
    [callouts, chainPoints, root, attachments, skin, side, camera],
  )

  useFrame(() => {
    const state = last.current
    const moved = (a: Matrix4, b: Matrix4) => a.elements.some((value, i) => Math.abs(value - b.elements[i]) > STILL)
    if (moved(state.view, camera.matrixWorld) || moved(state.projection, camera.projectionMatrix)) {
      state.view.copy(camera.matrixWorld)
      state.projection.copy(camera.projectionMatrix)
      state.movedAt = performance.now()
      state.placedFor = null
      overlay.current?.setAttribute('data-moving', '')
      return
    }
    if (state.placedFor === samples || performance.now() - state.movedAt < REST_MS) return
    state.placedFor = samples

    const { left, right, top, bottom } = inset.current
    overlay.current?.style.setProperty('--label-width', `${labelWidth}px`)
    const free = { left: left + EDGE, top: top + EDGE, right: size.width - right - EDGE, bottom: size.height - bottom - EDGE }
    const behind = new Map<string, boolean>()
    const points: CalloutPoint[] = []
    callouts.forEach(({ id }, i) => {
      const found = target(samples[i], camera, size, free)
      if (!found) return
      behind.set(id, found.behind)
      points.push({ id, x: found.x, y: found.y })
    })
    const middle = (free.left + free.right) / 2
    const columns = {
      left: Math.max(free.left + labelWidth, middle - MAX_REACH),
      right: Math.min(free.right - labelWidth, middle + MAX_REACH),
    }
    const { fontSize, fontFamily } = getComputedStyle(overlay.current ?? document.body)
    const lines = longestWrap(callouts.filter(({ id }) => behind.has(id)), labelWidth, `700 ${fontSize} ${fontFamily}`)
    onPlace(
      placeCallouts(points, free, Math.max(ROW_HEIGHT, lines * LINE_HEIGHT + 4), maxPerSide).map((p) => ({ ...p, labelX: columns[p.side], behind: behind.get(p.id)! })),
    )
    overlay.current?.removeAttribute('data-moving')
  })

  return null
}
