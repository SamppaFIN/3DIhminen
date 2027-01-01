import { Bounds, OrbitControls, useBounds, useGLTF } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { type Dispatch, type RefObject, type SetStateAction, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Box3, Group, Mesh, MeshBasicMaterial, type Object3D, type PerspectiveCamera, Vector3 } from 'three'
import type { Callout, CalloutTarget } from '../callouts'
import { meshesOf, type Structure } from '../data/connections'
import type { Muscle } from '../data/muscles'
import type { LayerPart } from '../data/layerParts'
import type { DistantSource, PainSources } from '../search/painSearch'
import { CalloutAnchors, type ShownCallout } from './Callouts'
import { CalloutLabels } from './CalloutLabels'
import { ChainPath } from './ChainPath'
import { referredPath, tissuePath } from './chainPath'
import { classifyArmRegion, computeArmLandmarks, trunkRegion } from './armRegions'
import { highlightNodes } from './highlight'
import { connectiveInFront, setConnectiveGlow } from './glow'
import { applyLayerVisibility, type LayerVisibility } from './layers'
import { LayerPeel, MIN_DISTANCE } from './LayerPeel'
import type { DanceStyle } from './dances'
import { BODY_BOUNDS, type BodyArea, DANCE_BOUNDS, type BodySide } from './body'
import { classifyHeadRegion, computeHeadLandmarks } from './headRegions'
import { Mannequin, type Part } from './Mannequin'
import { mirrorRightSide, mirrorX, type Side, sideOfPoint } from './mirror'
import { BODY_MODELS, type BodyModel, type ModelName, modelsNeeded, modelsToLoad, modelUrl } from './models'
import { type Classify, PainMarker, type PainPoint, PainPicker } from './PainPicker'
import { classifyRegion, computeLandmarks, legCentreAt } from './regions'
import { sampleParts } from './samples'
import { Skeleton } from './Skeleton'
import { freeShare, type Inset } from './stage'
import { Floor, StageLight } from './StageLight'
import { StageOffset } from './StageOffset'
import { computeTrunkLandmarks } from './trunkRegions'

const ATTACHMENTS_URL = modelUrl('attachments')
const NO_CALLOUTS: Callout[] = []

// Default view: from the front, slightly from the outer side of the right leg.
const DEFAULT_DIRECTION = new Vector3(-0.35, 0.15, 1).normalize()
const FIT_MARGIN = 1.1
// Keeps some of the leg in view when focusing on a small muscle.
const MIN_FOCUS_DISTANCE = 0.3

// How much of the label columns' width is kept free of the model.
const LABEL_ROOM = 1.3

// --source-local and --source-distant from design-brief.md, in sRGB.
const LOCAL_COLOR = '#f29000'
const DISTANT_COLOR = '#9260da'

// Fits height and width separately, so the tall, narrow leg fills a portrait phone screen.
// (drei's Bounds fits the largest dimension to both, which leaves the leg small on phones.)
// free: the share of the canvas that the panel and controls leave free (stage.ts).
function fitDistance(size: Vector3, camera: PerspectiveCamera, free: { x: number; y: number }): number {
  const tanHalfVertical = Math.tan((camera.fov * Math.PI) / 360)
  const depth = Math.max(size.x, size.z)
  const forHeight = size.y / 2 / (tanHalfVertical * free.y)
  const forWidth = depth / 2 / (tanHalfVertical * camera.aspect * free.x)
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
  // Also in the picture: the pain point, which referred pain's muscle can be far from.
  include?: Vector3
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

// A loaded model, and its left side if that is mirrored from the right.
type LoadedModel = { scene: Object3D; left: Object3D | null }
type LoadedModels = Partial<Record<ModelName, LoadedModel>>

type ModelProps = {
  // Holds the models loaded so far, so picking, highlighting and layers work across them.
  root: Object3D
  models: LoadedModels
  attachments: Object3D | null
  // Every model needed is loaded.
  complete: boolean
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
  // What the panel and controls cover; read when the camera moves.
  inset: RefObject<Inset>
  // A new value turns the view half way round the model.
  turnKey: number
  painPoint: PainPoint | null
  // The chain's steps after the pain point, and how many of them have lit up.
  chain: { refs: string[]; lit: number; referred: boolean } | null
  callouts: Callout[]
  maxPerSide: number
  labelWidth: number
  overlay: RefObject<HTMLElement | null>
  onPlaceCallouts: (placed: ShownCallout[]) => void
}

// The parts of three-stdlib's OrbitControls used here.
type TurnControls = { target: Vector3; getAzimuthalAngle: () => number; setAzimuthalAngle: (angle: number) => void }

function isInside(object: Object3D | null, model: LoadedModel | undefined): boolean {
  for (let node = object; node; node = node.parent) if (node === model?.scene || node === model?.left) return true
  return false
}

// Where the body's parts are, once all the models they are read from are loaded.
function computeBodyLandmarks({ 'lower-limb': lower, 'upper-limb': upper, trunk, 'head-neck': head }: LoadedModels) {
  if (!lower || !upper || !trunk || !head) return null
  return {
    leg: computeLandmarks(lower.scene),
    arm: computeArmLandmarks(upper.scene),
    trunk: computeTrunkLandmarks(trunk.scene),
    head: computeHeadLandmarks(head.scene),
  }
}

// Puts a model under the root, with its left side mirrored from the right (mirror.ts). In a layout
// effect, not during render: StrictMode renders twice. The root has the model before `onLoad`, so
// what is then rendered finds its parts.
function ModelFile({ name, root, onLoad }: { name: ModelName; root: Object3D; onLoad: (name: ModelName, model: LoadedModel) => void }) {
  const { scene } = useGLTF(modelUrl(name))
  const left = useMemo(() => (BODY_MODELS.includes(name as BodyModel) ? mirrorRightSide(scene) : null), [name, scene])
  useLayoutEffect(() => {
    const parts = left ? [scene, left] : [scene]
    root.add(...parts)
    onLoad(name, { scene, left })
    return () => {
      root.remove(...parts)
    }
  }, [name, root, scene, left, onLoad])
  return null
}

function setVisible(object: Object3D, visible: boolean): void {
  object.visible = visible
}

function Model({
  root,
  models,
  attachments,
  complete,
  layers,
  resetKey,
  showAnatomy,
  dancing,
  nodeColors,
  focus,
  side,
  onPick,
  onPickPart,
  onLayersChange,
  inset,
  turnKey,
  painPoint,
  chain,
  callouts,
  maxPerSide,
  labelWidth,
  overlay,
  onPlaceCallouts,
}: ModelProps) {
  const bounds = useBounds()
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const controls = useThree((state) => state.controls) as unknown as TurnControls | null
  const canvas = useThree((state) => state.gl.domElement)
  const landmarks = useMemo(() => computeBodyLandmarks(models), [models])

  // The part of the body is known from the model the hit belongs to. The classifiers work on the
  // right side, so a point on the left is mirrored first.
  const classify = useMemo<Classify | null>(() => {
    if (!landmarks) return null
    const { elbowY } = landmarks.arm
    const { neckY } = landmarks.trunk
    return (hitPoint, hitNormal, object) => {
      const left = sideOfPoint(hitPoint) === 'left'
      const point = left ? mirrorX(hitPoint) : hitPoint
      const normal = left ? mirrorX(hitNormal) : hitNormal
      if (isInside(object, models['head-neck'])) return classifyHeadRegion(point, landmarks.head, { elbowY, ...landmarks.trunk })
      if (isInside(object, models.trunk)) return trunkRegion(point, elbowY, neckY)
      if (isInside(object, models['upper-limb'])) return classifyArmRegion(point, normal, landmarks.arm, neckY)
      return classifyRegion(point, normal, landmarks.leg)
    }
  }, [landmarks, models])

  useEffect(() => {
    performance.mark('model-ready')
  }, [])

  useEffect(() => {
    setVisible(root, showAnatomy)
  }, [root, showAnatomy])

  useEffect(() => {
    applyLayerVisibility(root, layers)
    setConnectiveGlow(root, connectiveInFront(layers))
  }, [root, models, layers])

  useEffect(() => {
    highlightNodes(root, nodeColors, side)
  }, [root, models, nodeColors, side])

  const latestFocus = useRef(focus)
  useLayoutEffect(() => {
    latestFocus.current = focus
  }, [focus])

  // Default view: the whole body. A focus frames the anatomy itself, once its model is loaded; until
  // then the camera stays where it is, so the focus can keep its direction.
  useEffect(() => {
    if (showAnatomy && latestFocus.current) return
    const { min, max } = dancing ? DANCE_BOUNDS : BODY_BOUNDS
    const box = new Box3(new Vector3(...min), new Vector3(...max))
    const center = box.getCenter(new Vector3())
    const distance = fitDistance(box.getSize(new Vector3()), camera, freeShare(inset.current, canvas))
    bounds
      .refresh(box)
      .clip()
      .moveTo(center.clone().addScaledVector(DEFAULT_DIRECTION, distance))
      .lookAt({ target: center, up: [0, 1, 0] })
  }, [bounds, camera, canvas, inset, resetKey, showAnatomy, dancing])

  // Look at the focus from the side its aim lies on relative to the bones: deep calf muscles
  // from behind, plantar foot muscles from below. Runs once per new focus, when the models it needs are
  // loaded: an area its own parts, other things the landmarks of the whole body and the patches too.
  const focused = useRef<Focus | null>(null)
  useEffect(() => {
    if (!focus || focused.current === focus) return
    const missing = new Set(focus.meshes)
    root.traverse((object) => missing.delete(object.userData.name))
    if (missing.size > 0 || !(landmarks || focus.keepDirection) || (focus.attachmentMeshes.length > 0 && !attachments)) return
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
        inArm ||= isInside(object, models['upper-limb'])
        inTrunk ||= isInside(object, models.trunk)
        inHead ||= isInside(object, models['head-neck'])
      }
    })
    attachments?.traverse((object) => {
      if (focus.attachmentMeshes.includes(object.userData.name)) box.expandByObject(object)
    })
    if (focus.include) box.expandByPoint(focus.include)
    const center = box.getCenter(new Vector3())
    // The landmarks are on the right side: an aim on the left is mirrored, and so is the direction.
    const flip = side === 'left' ? -1 : 1
    let direction = camera.position.clone().sub(center).normalize()
    if (focus.view) {
      direction = new Vector3(focus.view[0] * flip, focus.view[1], focus.view[2]).normalize()
    } else if (!focus.keepDirection && landmarks) {
      const { leg, arm, trunk } = landmarks
      const aim = aimBox.getCenter(new Vector3()).multiply(new Vector3(flip, 1, 1))
      // Trunk, head and neck muscles are seen from the side they lie on relative to the spine.
      const bones = inHead
        ? { x: 0, z: trunk.atlasZ }
        : inTrunk
          ? { x: 0, z: trunk.spineZ }
          : legCentreAt(aim.y, inArm ? arm.boneCentres : leg.boneCentres)
      const outward = new Vector3((aim.x - bones.x) * flip, 0, aim.z - bones.z)
      const inFoot = !inArm && !inTrunk && !inHead && aim.y < leg.heelTopY
      const up = inFoot ? (aim.y < leg.footMidY ? -0.8 : 0.8) : 0.3
      if (outward.lengthSq() > 1e-6 || inFoot) direction = outward.normalize().add(new Vector3(0, up, 0)).normalize()
    }
    // Room for the name labels beside a selection.
    const share = freeShare(inset.current, canvas, focus.keepDirection ? 0 : labelWidth * LABEL_ROOM)
    const distance = Math.max(fitDistance(box.getSize(new Vector3()), camera, share), MIN_FOCUS_DISTANCE)
    bounds
      .refresh(box)
      .clip()
      .moveTo(center.clone().addScaledVector(direction, distance))
      .lookAt({ target: center, up: [0, 1, 0] })
  }, [focus, root, models, attachments, camera, canvas, inset, labelWidth, bounds, landmarks])

  // The controls' damping makes the turn smooth.
  const turned = useRef(turnKey)
  useEffect(() => {
    if (!controls || turned.current === turnKey) return
    turned.current = turnKey
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const offset = camera.position.clone().sub(controls.target)
      camera.position.copy(controls.target).add(offset.multiply(new Vector3(-1, 1, -1)))
    } else {
      controls.setAzimuthalAngle(controls.getAzimuthalAngle() + Math.PI)
    }
  }, [controls, camera, turnKey])

  // The refs are the same for every step that lights up, so the path is worked out once.
  const chainRefs = chain?.refs
  const referred = chain?.referred ?? false
  const chainLines = useMemo(() => {
    if (!painPoint || !chainRefs) return []
    const tissues = chainRefs.map((ref) => sampleParts(root, meshesOf(ref), side).map((s) => s.point))
    return referred ? referredPath(painPoint.point, painPoint.normal, tissues.at(-1)!) : tissuePath(painPoint.point, tissues)
  }, [painPoint, chainRefs, referred, root, side])
  // Each step's label points at the middle of its line; the last one at the end, in the muscle.
  const chainPoints = useMemo(
    () => [null, ...chainLines.map((line, i) => line[i === chainLines.length - 1 ? line.length - 1 : Math.floor(line.length / 2)] ?? null)],
    [chainLines],
  )

  // The labels look for their parts once all of them are there.
  const shownCallouts = showAnatomy && !complete ? NO_CALLOUTS : callouts

  return (
    <>
      <primitive object={root} />
      {chain && chainLines.length > 0 && <ChainPath key={chain.refs.join()} lines={chainLines} shown={chain.lit} dashed={referred} />}
      <CalloutAnchors
        root={root}
        attachments={attachments}
        skinUrl={modelUrl('skin')}
        callouts={shownCallouts}
        chainPoints={chainPoints}
        side={side}
        inset={inset}
        maxPerSide={maxPerSide}
        labelWidth={labelWidth}
        overlay={overlay}
        onPlace={onPlaceCallouts}
      />
      {/* Only with every part there: the search looks at all that lies near the point. */}
      {showAnatomy && complete && classify && <PainPicker root={root} classify={classify} onPick={onPick} onPickPart={layers.skin ? null : onPickPart} />}
      {showAnatomy && <LayerPeel root={root} focus={focus} resetKey={resetKey} layers={layers} onChange={onLayersChange} />}
    </>
  )
}

function showOnly(root: Object3D, nodeNames: string[] | null): void {
  for (const node of root.children) node.visible = !!nodeNames?.includes(node.userData.name)
}

// Origin (red) and insertion (blue) patches of the selected muscle, drawn on top of everything:
// the muscle itself would otherwise cover its own attachments.
function Attachments({ nodeNames, side, onLoad }: { nodeNames: string[] | null; side: Side; onLoad: (scene: Object3D) => void }) {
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
    onLoad(scene)
  }, [scene, onLoad])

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

type ViewerProps = Omit<ModelProps, 'root' | 'models' | 'attachments' | 'complete' | 'nodeColors' | 'overlay' | 'onPlaceCallouts'> & {
  // The model of the part of the body opened, which is loaded before the others.
  firstModel?: BodyModel
  emphasis: Emphasis | null
  onSelectBodyArea: (area: BodyArea, side: BodySide) => void
  onOpenCallout: (target: CalloutTarget) => void
  // Hides the labels, so nothing covers the model.
  showCallouts: boolean
  danceStyle: DanceStyle
}

export function Viewer({ firstModel, emphasis, onSelectBodyArea, onOpenCallout, showCallouts, danceStyle, ...modelProps }: ViewerProps) {
  const { painPoint, showAnatomy, dancing, callouts, layers } = modelProps
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const nodeColors = useMemo(() => emphasisColors(emphasis), [emphasis])
  const attachmentNodes = emphasis?.kind === 'muscle' ? (emphasis.muscle.attachmentMeshes ?? null) : null
  const overlay = useRef<HTMLDivElement>(null)
  const [placed, setPlaced] = useState<ShownCallout[]>([])
  const [hovered, setHovered] = useState<Part | null>(null)
  const [root] = useState(() => new Group())
  const [models, setModels] = useState<LoadedModels>({})
  const [attachments, setAttachments] = useState<Object3D | null>(null)
  const addModel = useCallback((name: ModelName, model: LoadedModel) => setModels((current) => ({ ...current, [name]: model })), [])

  const coverAnatomy = useCallback((covered: boolean) => setVisible(root, !covered), [root])

  const needs = { anatomy: showAnatomy, dancing, vessels: layers.vessels, first: firstModel }
  const loaded = Object.keys(models) as ModelName[]
  const complete = modelsNeeded(needs).every((name) => models[name])
  // The figure stays until there is something to see in its place.
  const look = showAnatomy && loaded.length > 0 ? (layers.skin ? 'skin' : 'ghost') : dancing && complete ? 'hidden' : 'solid'

  return (
    <>
      <Canvas camera={{ fov: 35, position: [0, 0.3, 1.5] }}>
        <StageLight />
        <StageOffset inset={modelProps.inset} />
        <OrbitControls makeDefault minDistance={MIN_DISTANCE} />
        <Suspense fallback={null}>
          <Bounds maxDuration={reducedMotion ? 0.01 : 0.7}>
            <Model
              {...modelProps}
              root={root}
              models={models}
              attachments={attachments}
              complete={complete}
              nodeColors={nodeColors}
              overlay={overlay}
              onPlaceCallouts={setPlaced}
            />
          </Bounds>
        </Suspense>
        {modelsToLoad(needs, loaded).map((name) => (
          <Suspense key={name} fallback={null}>
            <ModelFile name={name} root={root} onLoad={addModel} />
          </Suspense>
        ))}
        {(attachmentNodes || attachments) && (
          <Suspense fallback={null}>
            <Attachments nodeNames={attachmentNodes} side={modelProps.side} onLoad={setAttachments} />
          </Suspense>
        )}
        <Suspense fallback={null}>
          <Mannequin
            look={look}
            onCover={coverAnatomy}
            hovered={hovered}
            onHover={setHovered}
            onSelect={onSelectBodyArea}
          />
        </Suspense>
        {BODY_MODELS.every((name) => models[name]) && (
          <Skeleton scenes={BODY_MODELS.map((name) => models[name]!.scene)} dancing={dancing && !showAnatomy} style={danceStyle} />
        )}
        {!showAnatomy && <Floor />}
        {painPoint && <PainMarker point={painPoint.point} normal={painPoint.normal} />}
      </Canvas>
      <p className="loading" role="status">
        {(showAnatomy || dancing) && !complete ? 'Ladataan anatomiaa…' : ''}
      </p>
      <CalloutLabels
        ref={overlay}
        hidden={!showCallouts}
        callouts={callouts}
        placed={placed}
        hovered={hovered}
        onHoverArea={setHovered}
        onOpen={onOpenCallout}
      />
    </>
  )
}
