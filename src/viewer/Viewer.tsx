import { Bounds, OrbitControls, useBounds, useGLTF } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { type Dispatch, type SetStateAction, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Box3, Group, Mesh, MeshBasicMaterial, type Object3D, type PerspectiveCamera, Vector3 } from 'three'
import { meshesOf, type Structure } from '../data/connections'
import type { Muscle } from '../data/muscles'
import type { LayerPart } from '../data/layerParts'
import type { DistantSource, PainSources } from '../search/painSearch'
import { classifyArmRegion, computeArmLandmarks, trunkRegion } from './armRegions'
import { highlightNodes } from './highlight'
import { connectiveInFront, setConnectiveGlow } from './glow'
import { applyLayerVisibility, type LayerVisibility } from './layers'
import { LayerPeel, MIN_DISTANCE } from './LayerPeel'
import type { DanceStyle } from './dances'
import { BODY_BOUNDS, type BodyArea, DANCE_BOUNDS, type BodySide } from './body'
import { classifyHeadRegion, computeHeadLandmarks } from './headRegions'
import { Mannequin } from './Mannequin'
import { mirrorRightSide, mirrorX, type Side, sideOfPoint } from './mirror'
import { type Classify, PainMarker, type PainPoint, PainPicker } from './PainPicker'
import { classifyRegion, computeLandmarks, legCentreAt } from './regions'
import { Skeleton } from './Skeleton'
import { computeTrunkLandmarks } from './trunkRegions'

// Relative to the page (base './' in vite.config.ts), so the models load under the GitHub Pages path too.
const MODELS = `${import.meta.env.BASE_URL}models`
const LOWER_LIMB_URL = `${MODELS}/lower-limb.glb`
const UPPER_LIMB_URL = `${MODELS}/upper-limb.glb`
const TRUNK_URL = `${MODELS}/trunk.glb`
const HEAD_NECK_URL = `${MODELS}/head-neck.glb`
const ATTACHMENTS_URL = `${MODELS}/attachments.glb`
// The heart and the vessels of the trunk, head and neck; both sides, so not mirrored.
const VESSELS_URL = `${MODELS}/vessels.glb`
// The nerves and ligaments of the trunk, head and neck; likewise both sides.
const NERVES_LIGAMENTS_URL = `${MODELS}/nerves-ligaments.glb`

// Default view: from the front, slightly from the outer side of the right leg.
const DEFAULT_DIRECTION = new Vector3(-0.35, 0.15, 1).normalize()
const FIT_MARGIN = 1.1
// Keeps some of the leg in view when focusing on a small muscle.
const MIN_FOCUS_DISTANCE = 0.3

// --source-local and --source-distant from design-brief.md, in sRGB.
const LOCAL_COLOR = '#f29000'
const DISTANT_COLOR = '#9260da'

// Fits height and width separately, so the tall, narrow leg fills a portrait phone screen.
// (drei's Bounds fits the largest dimension to both, which leaves the leg small on phones.)
function fitDistance(size: Vector3, camera: PerspectiveCamera): number {
  const tanHalfVertical = Math.tan((camera.fov * Math.PI) / 360)
  const depth = Math.max(size.x, size.z)
  const forHeight = size.y / 2 / tanHalfVertical
  const forWidth = depth / 2 / (tanHalfVertical * camera.aspect)
  return FIT_MARGIN * Math.max(forHeight, forWidth) + depth / 2
}

// What the model colours:
// - muscle: the muscle as it is (others dimmed), with its attachments, and its connected muscles.
// - sources: local and distant pain sources, with the tendons and fascia on their chains.
// - chain: the first `lit` steps of a chain (refs as in chainSteps); the rest is dimmed.
// - structure: a tendon or fascia as it is, with the muscles that pull on it.
// - part: a vessel, nerve or ligament as it is.
export type Emphasis =
  | { kind: 'muscle'; muscle: Muscle; connected: DistantSource[] }
  | { kind: 'structure'; structure: Structure; connected: DistantSource[] }
  | { kind: 'sources'; sources: PainSources }
  | { kind: 'chain'; steps: string[]; lit: number }
  | { kind: 'part'; part: LayerPart }

// What the camera frames: all `meshes` (plus attachment patches), seen from the side that `aim`
// lies on relative to the bones, or from the current direction with keepDirection (e.g. areas
// framed by their bones), or from `view` when given. Parts on both sides are framed on `side`
// (default right). A new object moves the camera, even with the same content.
export type Focus = {
  meshes: string[]
  attachmentMeshes: string[]
  aim: string[]
  keepDirection?: boolean
  view?: readonly [number, number, number]
  side?: Side
}

type NodeColors = Map<string, string | null>

function emphasisColors(emphasis: Emphasis | null): NodeColors | null {
  if (!emphasis) return null
  const colors: NodeColors = new Map()
  const set = (ref: string, color: string | null) => {
    for (const mesh of meshesOf(ref)) colors.set(mesh, color)
  }

  if (emphasis.kind === 'muscle' || emphasis.kind === 'structure') {
    for (const { refs } of emphasis.connected) for (const ref of refs) if (ref.startsWith('structure:')) set(ref, null)
    for (const { muscle } of emphasis.connected) set(`muscle:${muscle.id}`, DISTANT_COLOR)
    const own = emphasis.kind === 'muscle' ? emphasis.muscle.meshes : emphasis.structure.meshes
    for (const mesh of own) colors.set(mesh, null)
  } else if (emphasis.kind === 'part') {
    for (const mesh of emphasis.part.meshes) colors.set(mesh, null)
  } else if (emphasis.kind === 'sources') {
    const { local, distant } = emphasis.sources
    if (local.length === 0 && distant.length === 0) return null
    for (const { refs } of distant) for (const ref of refs) if (ref.startsWith('structure:')) set(ref, null)
    for (const { muscle } of distant) set(`muscle:${muscle.id}`, DISTANT_COLOR)
    for (const muscle of local) set(`muscle:${muscle.id}`, LOCAL_COLOR)
  } else {
    // Pain chains run through tendons and fascia and end at the distant muscle.
    for (const ref of emphasis.steps.slice(0, emphasis.lit)) {
      if (ref.startsWith('structure:')) set(ref, null)
      else if (ref.startsWith('muscle:')) set(ref, DISTANT_COLOR)
    }
  }
  return colors
}

type ModelProps = {
  layers: LayerVisibility
  // Changing this value moves the camera back to the default view.
  resetKey: number
  // false: the whole-body figure is shown and the anatomy is hidden.
  showAnatomy: boolean
  // The whole-body figure is replaced by its dancing skeleton.
  dancing: boolean
  nodeColors: NodeColors | null
  focus: Focus | null
  // The side of the body the emphasis and attachments are shown on.
  side: Side
  onPick: (pain: PainPoint) => void
  onPickPart: (name: string) => void
  // Zooming past the surface in view peels layers (LayerPeel.tsx).
  onLayersChange: Dispatch<SetStateAction<LayerVisibility>>
}

function isInside(object: Object3D | null, ...ancestors: Object3D[]): boolean {
  for (let node = object; node; node = node.parent) if (ancestors.includes(node)) return true
  return false
}

function setVisible(object: Object3D, visible: boolean): void {
  object.visible = visible
}

function Model({ layers, resetKey, showAnatomy, dancing, nodeColors, focus, side, onPick, onPickPart, onLayersChange }: ModelProps) {
  const { scene: lower } = useGLTF(LOWER_LIMB_URL)
  const { scene: upper } = useGLTF(UPPER_LIMB_URL)
  const { scene: trunk } = useGLTF(TRUNK_URL)
  const { scene: head } = useGLTF(HEAD_NECK_URL)
  const { scene: attachments } = useGLTF(ATTACHMENTS_URL)
  const { scene: vessels } = useGLTF(VESSELS_URL)
  const { scene: nervesLigaments } = useGLTF(NERVES_LIGAMENTS_URL)
  // The left side of each model, mirrored from the right (mirror.ts).
  const [lowerL, upperL, trunkL, headL] = useMemo(() => [lower, upper, trunk, head].map(mirrorRightSide), [lower, upper, trunk, head])
  // One root for all models, so picking, highlighting and layers work across them. The models are
  // moved under it in a layout effect, not during render: StrictMode renders twice, and moving them
  // in a memo left them under the root it threw away.
  const scenes = useMemo(
    () => [lower, upper, trunk, head, lowerL, upperL, trunkL, headL, vessels, nervesLigaments],
    [lower, upper, trunk, head, lowerL, upperL, trunkL, headL, vessels, nervesLigaments],
  )
  const root = useMemo(() => new Group(), [])
  useLayoutEffect(() => {
    root.add(...scenes)
    return () => {
      root.remove(...scenes)
    }
  }, [root, scenes])
  const bounds = useBounds()
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const legLandmarks = useMemo(() => computeLandmarks(lower), [lower])
  const armLandmarks = useMemo(() => computeArmLandmarks(upper), [upper])
  const trunkLandmarks = useMemo(() => computeTrunkLandmarks(trunk), [trunk])
  const headLandmarks = useMemo(() => computeHeadLandmarks(head), [head])
  const { neckY } = trunkLandmarks

  // The part of the body is known from the model the hit belongs to. The classifiers work on the
  // right side, so a point on the left is mirrored first.
  const classify = useCallback<Classify>(
    (hitPoint, hitNormal, object) => {
      const left = sideOfPoint(hitPoint) === 'left'
      const point = left ? mirrorX(hitPoint) : hitPoint
      const normal = left ? mirrorX(hitNormal) : hitNormal
      if (isInside(object, head, headL)) {
        return classifyHeadRegion(point, headLandmarks, { elbowY: armLandmarks.elbowY, ...trunkLandmarks })
      }
      if (isInside(object, trunk, trunkL)) return trunkRegion(point, armLandmarks.elbowY, neckY)
      if (isInside(object, upper, upperL)) return classifyArmRegion(point, normal, armLandmarks, neckY)
      return classifyRegion(point, normal, legLandmarks)
    },
    [upper, trunk, head, upperL, trunkL, headL, armLandmarks, legLandmarks, trunkLandmarks, headLandmarks, neckY],
  )

  useEffect(() => {
    performance.mark('model-ready')
  }, [])

  useEffect(() => {
    setVisible(root, showAnatomy)
  }, [root, showAnatomy])

  useEffect(() => {
    applyLayerVisibility(root, layers)
    setConnectiveGlow(root, connectiveInFront(layers))
  }, [root, layers])

  useEffect(() => {
    highlightNodes(root, nodeColors, side)
  }, [root, nodeColors, side])

  // Default view: the whole figure, or all the muscles (not the bones, which reach the spine).
  useEffect(() => {
    const box = new Box3()
    if (showAnatomy) {
      root.traverse((object) => {
        if (object.userData.name === 'Muscles') box.expandByObject(object)
      })
    } else {
      const { min, max } = dancing ? DANCE_BOUNDS : BODY_BOUNDS
      box.set(new Vector3(...min), new Vector3(...max))
    }
    const center = box.getCenter(new Vector3())
    const distance = fitDistance(box.getSize(new Vector3()), camera)
    bounds
      .refresh(box)
      .clip()
      .moveTo(center.clone().addScaledVector(DEFAULT_DIRECTION, distance))
      .lookAt({ target: center, up: [0, 1, 0] })
  }, [bounds, camera, root, resetKey, showAnatomy, dancing])

  // Look at the focus from the side its aim lies on relative to the bones: deep calf muscles
  // from behind, plantar foot muscles from below. Runs once per new focus.
  const focused = useRef<Focus | null>(null)
  useEffect(() => {
    if (!focus || focused.current === focus) return
    focused.current = focus
    const box = new Box3()
    const aimBox = new Box3()
    let inArm = false
    let inTrunk = false
    let inHead = false
    const side = focus.side ?? 'right'
    root.traverse((object) => {
      if ((object.userData.side ?? side) !== side) return
      if (focus.meshes.includes(object.userData.name)) box.expandByObject(object)
      if (focus.aim.includes(object.userData.name)) {
        aimBox.expandByObject(object)
        inArm ||= isInside(object, upper, upperL)
        inTrunk ||= isInside(object, trunk, trunkL)
        inHead ||= isInside(object, head, headL)
      }
    })
    attachments.traverse((object) => {
      if (focus.attachmentMeshes.includes(object.userData.name)) box.expandByObject(object)
    })
    const center = box.getCenter(new Vector3())
    // The landmarks are on the right side: an aim on the left is mirrored, and so is the direction.
    const flip = side === 'left' ? -1 : 1
    const aim = aimBox.getCenter(new Vector3()).multiply(new Vector3(flip, 1, 1))
    // Trunk, head and neck muscles are seen from the side they lie on relative to the spine.
    const bones = inHead
      ? { x: 0, z: trunkLandmarks.atlasZ }
      : inTrunk
        ? { x: 0, z: trunkLandmarks.spineZ }
        : legCentreAt(aim.y, inArm ? armLandmarks.boneCentres : legLandmarks.boneCentres)
    const outward = new Vector3((aim.x - bones.x) * flip, 0, aim.z - bones.z)
    const inFoot = !inArm && !inTrunk && !inHead && aim.y < legLandmarks.heelTopY
    const up = inFoot ? (aim.y < legLandmarks.footMidY ? -0.8 : 0.8) : 0.3
    const direction = focus.view
      ? new Vector3(focus.view[0] * flip, focus.view[1], focus.view[2]).normalize()
      : !focus.keepDirection && (outward.lengthSq() > 1e-6 || inFoot)
        ? outward.normalize().add(new Vector3(0, up, 0)).normalize()
        : camera.position.clone().sub(center).normalize()
    const distance = Math.max(fitDistance(box.getSize(new Vector3()), camera), MIN_FOCUS_DISTANCE)
    bounds
      .refresh(box)
      .clip()
      .moveTo(center.clone().addScaledVector(direction, distance))
      .lookAt({ target: center, up: [0, 1, 0] })
  }, [focus, root, upper, trunk, head, upperL, trunkL, headL, attachments, camera, bounds, legLandmarks, armLandmarks, trunkLandmarks])

  return (
    <>
      <primitive object={root} />
      {showAnatomy && <PainPicker root={root} classify={classify} onPick={onPick} onPickPart={onPickPart} />}
      {showAnatomy && <LayerPeel root={root} focus={focus} resetKey={resetKey} layers={layers} onChange={onLayersChange} />}
    </>
  )
}

function showOnly(root: Object3D, nodeNames: string[] | null): void {
  for (const node of root.children) node.visible = !!nodeNames?.includes(node.userData.name)
}

// Origin (red) and insertion (blue) patches of the selected muscle, drawn on top of everything:
// the muscle itself would otherwise cover its own attachments.
function Attachments({ nodeNames, side }: { nodeNames: string[] | null; side: Side }) {
  const { scene } = useGLTF(ATTACHMENTS_URL)
  const mirror = useMemo(() => mirrorRightSide(scene), [scene])
  const material = useMemo(() => new MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }), [])

  useEffect(() => {
    for (const root of [scene, mirror]) {
      root.traverse((object) => {
        if (!(object instanceof Mesh)) return
        object.material = material
        object.renderOrder = 2
      })
    }
  }, [scene, mirror, material])

  useEffect(() => {
    showOnly(scene, side === 'right' ? nodeNames : null)
    showOnly(mirror, side === 'left' ? nodeNames : null)
  }, [scene, mirror, nodeNames, side])

  return (
    <>
      <primitive object={scene} />
      <primitive object={mirror} />
    </>
  )
}

type ViewerProps = Omit<ModelProps, 'nodeColors'> & {
  painPoint: PainPoint | null
  emphasis: Emphasis | null
  onSelectBodyArea: (area: BodyArea, side: BodySide) => void
  danceStyle: DanceStyle
}

export function Viewer({ painPoint, emphasis, onSelectBodyArea, danceStyle, ...modelProps }: ViewerProps) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const nodeColors = useMemo(() => emphasisColors(emphasis), [emphasis])
  const attachmentNodes = emphasis?.kind === 'muscle' ? (emphasis.muscle.attachmentMeshes ?? null) : null

  return (
    <Canvas camera={{ fov: 35, position: [0, 0.3, 1.5] }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[1, 2, 2]} intensity={1.5} />
      <directionalLight position={[-1, 1, -2]} intensity={0.8} />
      <OrbitControls makeDefault minDistance={MIN_DISTANCE} />
      <Suspense fallback={null}>
        <Bounds maxDuration={reducedMotion ? 0.01 : 0.4}>
          <Model {...modelProps} nodeColors={nodeColors} />
        </Bounds>
        <Attachments nodeNames={attachmentNodes} side={modelProps.side} />
      </Suspense>
      <Suspense fallback={null}>
        <Mannequin visible={!modelProps.showAnatomy && !modelProps.dancing} onSelect={onSelectBodyArea} />
      </Suspense>
      <Suspense fallback={null}>
        <Skeleton dancing={modelProps.dancing && !modelProps.showAnatomy} style={danceStyle} />
      </Suspense>
      {painPoint && <PainMarker point={painPoint.point} normal={painPoint.normal} />}
    </Canvas>
  )
}
