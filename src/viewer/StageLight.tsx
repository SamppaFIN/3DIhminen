import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// Soft light from all around, so the muscles have form also on their shaded side. Generated here:
// nothing is downloaded.
const ENVIRONMENT = 0.16

export function StageLight() {
  const get = useThree((state) => state.get)
  useEffect(() => {
    const { gl, scene } = get()
    const generator = new PMREMGenerator(gl)
    const target = generator.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = ENVIRONMENT
    return () => {
      scene.environment = null
      target.dispose()
      generator.dispose()
    }
  }, [get])

  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[1, 2, 2]} intensity={1.7} />
      <directionalLight position={[-1.5, 1, -2]} intensity={1.1} />
    </>
  )
}

// The shadow under the whole-body figure and a ring around it, so it stands on something.
export function Floor() {
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 0]}>
      <mesh raycast={() => {}}>
        <circleGeometry args={[0.5, 48]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader="varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
          fragmentShader="varying vec2 at; void main() { float r = length(at / vec2(0.34, 0.24)); gl_FragColor = vec4(0.05, 0.09, 0.14, 0.34 * exp(-r * r * 1.6)); }"
        />
      </mesh>
      <mesh raycast={() => {}}>
        <ringGeometry args={[0.52, 0.523, 96]} />
        <meshBasicMaterial color="#7f93a6" transparent opacity={0.5} depthWrite={false} />
      </mesh>
    </group>
  )
}
