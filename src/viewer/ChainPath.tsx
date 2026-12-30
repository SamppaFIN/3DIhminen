import { Line } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { type ComponentRef, useMemo, useRef } from 'react'
import { CatmullRomCurve3, Color, type Mesh, type Vector3 } from 'three'

// The chain as a line of light on the model: it grows from the pain point to the source as the steps
// light up (useReveal), and then a small light runs back along it once, from the source to the pain
// point, to tie the two together. Drawn on top of everything, so it is seen inside the body.

// --pain and --source-distant from design-brief.md, in sRGB.
const PAIN = new Color('#00b3d4')
const SOURCE = new Color('#9260da')
const GROW_SECONDS = 0.3
const TRAVEL_SECONDS = 2.6
// The travelling light keeps its size on the screen: its radius per metre of camera distance.
const LIGHT_SIZE = 0.007

type Props = {
  // One line per step after the pain point (chainPath.ts).
  lines: Vector3[][]
  // How many of them are shown.
  shown: number
  // Referred pain: no tissue link, so a dashed line.
  dashed: boolean
}

export function ChainPath({ lines, shown, dashed }: Props) {
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const light = useRef<Mesh>(null)
  const time = useRef(0)
  // Each step's line with its share of the colour change from the pain point to the source.
  const segments = useMemo(() => {
    const all = lines.flat().length
    return lines.map((points, i) => {
      const before = lines.slice(0, i).flat().length
      return { points, colors: points.map((_, j) => PAIN.clone().lerp(SOURCE, (before + j) / all)) }
    })
  }, [lines])
  const curve = useMemo(() => {
    const points = lines.flat().filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]) > 1e-5)
    return points.length > 1 ? new CatmullRomCurve3(points) : null
  }, [lines])
  const complete = shown >= lines.length

  useFrame(({ camera }, delta) => {
    if (!light.current) return
    time.current = complete ? time.current + delta : 0
    const phase = time.current / TRAVEL_SECONDS
    light.current.visible = complete && !reducedMotion && phase > 0 && phase < 1
    if (!light.current.visible || !curve) return
    curve.getPointAt(1 - phase, light.current.position)
    light.current.scale.setScalar(LIGHT_SIZE * camera.position.distanceTo(light.current.position))
  })

  return (
    <>
      {segments.map(({ points, colors }, i) =>
        i < shown && points.length > 1 ? <Segment key={i} points={points} colors={colors} dashed={dashed} instant={reducedMotion} /> : null,
      )}
      <mesh ref={light} visible={false} renderOrder={5}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} transparent toneMapped={false} />
      </mesh>
    </>
  )
}

function Segment({ points, colors, dashed, instant }: { points: Vector3[]; colors: Color[]; dashed: boolean; instant: boolean }) {
  const line = useRef<ComponentRef<typeof Line>>(null)
  const halo = useRef<ComponentRef<typeof Line>>(null)
  const grown = useRef(instant ? 1 : 0)
  useFrame((_, delta) => {
    grown.current = Math.min(1, grown.current + delta / GROW_SECONDS)
    const count = Math.ceil(grown.current * (points.length - 1))
    for (const ref of [line, halo]) if (ref.current) ref.current.geometry.instanceCount = count
  })
  // A white edge under the line keeps it readable on the muscles as well as on the background.
  return (
    <>
      <Line ref={halo} points={points} color="#ffffff" lineWidth={dashed ? 6 : 8} transparent opacity={0.75} depthTest={false} renderOrder={3} toneMapped={false} dashed={dashed} dashSize={0.012} gapSize={0.008} />
      <Line ref={line} points={points} vertexColors={colors} lineWidth={dashed ? 3 : 4.5} transparent depthTest={false} renderOrder={4} toneMapped={false} dashed={dashed} dashSize={0.012} gapSize={0.008} />
    </>
  )
}
