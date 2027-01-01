import { useGLTF } from '@react-three/drei'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, type Group, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import type { BodyArea, BodySide } from './body'
import { modelUrl } from './models'
import { withSkin } from './skinShader'

// The whole-body figure: the body surface from Z-Anatomy, in the same frame as the anatomy models
// (metres, +Y up, +Z front, right side at -X). Every skin region carries the body area and side
// it belongs to (userData.area and userData.side, from scripts/export-skin.py); clicking a region
// zooms into that area's anatomy on that side. Over the anatomy the skin stays as a ghost: only its
// outline shows, so a part of the body is seen in its place.

const SKIN = new Color('#e3bfa6')
const SKIN_HOVER = new Color('#f2cdb2')
const EYE_WHITE = new Color('#f4f1ec')
const IRIS = new Color('#4a5560')
const PUPIL = new Color('#0b0f14')
// Plain shorts, painted on the skin between these heights (metres), keep the figure neutral.
const SHORTS = new Color('#5b7186')
const SHORTS_HOVER = new Color('#6f879d')
const SHORTS_TOP = 0.985
const SHORTS_HEM = 0.685
const SHORTS_AREAS = new Set<BodyArea>(['pelvis', 'thigh', 'abdomen', 'back'])
const FADE_SECONDS = 0.4
// The ghost's outline: brightest where the skin turns away from the camera.
const GHOST_COLOR = 'vec3(0.42, 0.62, 0.74)'
const GHOST_OPACITY = 0.38

export type Part = { area: BodyArea; side: BodySide }

// The region a hit belongs to: the nearest node that carries an area.
function partOf(object: Object3D | null): Part | null {
  for (let node = object; node; node = node.parent) {
    if (node.userData.area) return { area: node.userData.area, side: node.userData.side ?? 'centre' }
  }
  return null
}

const key = (part: Part | null) => (part ? `${part.area}|${part.side}` : null)

// Turns a material into its outline as `ghost` goes from 0 to 1. surface: whether it is skin
// (skinShader.ts) or an eye. shorts: the colour of the shorts on the areas that have them.
function withGhost(material: MeshStandardMaterial, ghost: { value: number }, surface: 'skin' | 'eye', shorts?: Color): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.ghost = ghost
    shader.vertexShader = `varying vec3 bodyPoint;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nbodyPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    )
    shader.fragmentShader = `varying vec3 bodyPoint;\n${surface === 'skin' ? withSkin(shader.fragmentShader) : shader.fragmentShader}`
    if (shorts) {
      shader.uniforms.shorts = { value: shorts }
      shader.fragmentShader = `uniform vec3 shorts;\n${shader.fragmentShader}`.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float inShorts = step(${SHORTS_HEM}, bodyPoint.y) * step(bodyPoint.y, ${SHORTS_TOP});
float edge = min(bodyPoint.y - ${SHORTS_HEM}, ${SHORTS_TOP} - bodyPoint.y);
diffuseColor.rgb = mix(diffuseColor.rgb, shorts * (edge < 0.012 ? 0.75 : 1.0), inShorts);
skinAmount = 1.0 - inShorts;`,
      ).replace(
        '#include <opaque_fragment>',
        // One even shade at the crotch, where cloth would hide the shapes under it.
        `float crotch = inShorts * (1.0 - smoothstep(0.055, 0.1, abs(bodyPoint.x))) * smoothstep(0.69, 0.74, bodyPoint.y) * (1.0 - smoothstep(0.86, 0.91, bodyPoint.y));
outgoingLight = mix(outgoingLight, shorts * 0.62, crotch);
#include <opaque_fragment>`,
      )
    }
    shader.fragmentShader = `uniform float ghost;\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      `float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
diffuseColor.a *= mix(1.0, rim * ${GHOST_OPACITY}, ghost);
outgoingLight = mix(outgoingLight, ${GHOST_COLOR}, ghost);
#include <opaque_fragment>`,
    )
  }
  material.customProgramCacheKey = () => (shorts ? 'skin-shorts' : surface)
  return material
}

// The perineum's skin is left out of the model to keep the figure neutral. The gap it leaves
// between the thighs narrows downwards from about 5 cm wide at y 0.835 to nothing at y 0.765. An
// ellipsoid closes it, set back a little from the skin around it.
const CROTCH = { position: [0, 0.848, -0.024] as const, scale: [0.042, 0.092, 0.09] as const }
const CROTCH_PART: Part = { area: 'pelvis', side: 'centre' }
// The irises are rings: a dark disc behind each is the pupil.
const PUPILS: { position: [number, number, number]; part: Part }[] = [
  { position: [-0.0306, 1.5909, 0.0698], part: { area: 'head', side: 'right' } },
  { position: [0.0306, 1.5909, 0.0698], part: { area: 'head', side: 'left' } },
]
const PUPIL_RADIUS = 0.004

type Props = {
  // solid: the whole-body figure, whose parts can be chosen. skin: the skin layer over the anatomy.
  // ghost: its outline over the anatomy.
  look: 'solid' | 'skin' | 'ghost' | 'hidden'
  // Called on every frame over the anatomy: whether the skin hides it all, so it need not be drawn.
  onCover: (covered: boolean) => void
  // The area under the pointer, here or on its label.
  hovered: Part | null
  onHover: (part: Part | null) => void
  onSelect: (area: BodyArea, side: BodySide) => void
}

export function Mannequin({ look, onCover, hovered: hoveredPart, onHover, onSelect }: Props) {
  const visible = look === 'solid'
  const hovered = visible ? key(hoveredPart) : null
  const { scene } = useGLTF(modelUrl('skin'))
  const materials = useMemo(() => {
    // One value for all, so the whole skin turns into its outline together.
    const ghost = { value: 0 }
    const material = (surface: 'skin' | 'eye', color: Color, shorts?: Color) =>
      withGhost(
        // Both sides, so a hair's breadth between two regions shows skin and not the background.
        new MeshStandardMaterial({ color, roughness: surface === 'skin' ? 0.55 : 0.3, transparent: true, side: DoubleSide, forceSinglePass: true }),
        ghost,
        surface,
        shorts,
      )
    return {
      skin: material('skin', SKIN),
      hover: material('skin', SKIN_HOVER),
      dressed: material('skin', SKIN, SHORTS),
      dressedHover: material('skin', SKIN_HOVER, SHORTS_HOVER),
      white: material('eye', EYE_WHITE),
      iris: material('eye', IRIS),
      pupil: material('eye', PUPIL),
      ghost,
    }
  }, [])
  const animated = useRef(materials)
  const group = useRef<Group>(null)
  const fade = useRef(1)
  const ghostliness = useRef(0)
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  // Skin regions of the hovered body area and side are warmer.
  useEffect(() => {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const name: string = object.userData.name ?? object.parent?.userData.name ?? ''
      if (name.startsWith('Iris')) object.material = materials.iris
      else if (name.startsWith('Anterior segment of eyeball')) object.material = materials.white
      else {
        const part = partOf(object)
        const isHovered = key(part) === hovered
        if (part && SHORTS_AREAS.has(part.area)) object.material = isHovered ? materials.dressedHover : materials.dressed
        else object.material = isHovered ? materials.hover : materials.skin
      }
    })
  }, [scene, materials, hovered])

  // Fades to the ghost when the anatomy is shown, away for the dance, and back for the whole body.
  useFrame((_, delta) => {
    const step = reducedMotion ? 1 : delta / FADE_SECONDS
    const towards = (from: number, to: number) => (to > from ? Math.min(to, from + step) : Math.max(to, from - step))
    fade.current = towards(fade.current, look === 'hidden' ? 0 : 1)
    ghostliness.current = towards(ghostliness.current, look === 'ghost' ? 1 : 0)
    const { ghost, ...skins } = animated.current
    ghost.value = ghostliness.current
    for (const material of Object.values(skins)) {
      material.opacity = fade.current
      material.depthWrite = fade.current > 0.99 && ghostliness.current === 0
    }
    if (group.current) group.current.visible = fade.current > 0
    if (look === 'skin' || look === 'ghost') onCover(look === 'skin' && ghostliness.current === 0)
  })

  const over = (event: ThreeEvent<PointerEvent>) => {
    if (!visible) return
    event.stopPropagation()
    onHover(partOf(event.object))
  }
  const click = (event: ThreeEvent<MouseEvent>) => {
    const part = partOf(event.object)
    if (!visible || !part || event.delta > 6) return
    event.stopPropagation()
    onSelect(part.area, part.side)
  }

  return (
    // Without handlers the ghost is left out of the pointer's raycasts.
    <group ref={group} {...(visible && { onPointerOver: over, onPointerOut: () => onHover(null), onClick: click })}>
      <primitive object={scene} />
      <mesh
        position={CROTCH.position}
        scale={CROTCH.scale}
        userData={CROTCH_PART}
        material={key(CROTCH_PART) === hovered ? materials.dressedHover : materials.dressed}
      >
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>
      {PUPILS.map(({ position, part }) => (
        <mesh key={part.side} position={position} userData={part} material={materials.pupil}>
          <circleGeometry args={[PUPIL_RADIUS, 24]} />
        </mesh>
      ))}
    </group>
  )
}
