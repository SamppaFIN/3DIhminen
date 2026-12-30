import { useFrame, useThree } from '@react-three/fiber'
import { type RefObject, useRef } from 'react'
import type { PerspectiveCamera } from 'three'
import type { Inset } from './stage'

// Per second; about a third of a second to settle.
const SPEED = 10

// Shifts the picture so that the model sits in the middle of the free part of the canvas, and slides
// it there when the panel opens or closes. Picking follows, because it uses the camera's projection.
export function StageOffset({ inset }: { inset: RefObject<Inset> }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const shown = useRef<{ x: number; y: number; size: typeof size } | null>(null)

  useFrame((_, delta) => {
    const { left, right, top, bottom } = inset.current
    const target = { x: (right - left) / 2, y: (bottom - top) / 2 }
    const last = shown.current
    if (last && last.size === size && last.x === target.x && last.y === target.y) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const share = last && !reducedMotion ? 1 - Math.exp(-SPEED * delta) : 1
    const step = (from: number, to: number) => (Math.abs(to - from) < 0.5 ? to : from + (to - from) * share)
    const x = step(last?.x ?? target.x, target.x)
    const y = step(last?.y ?? target.y, target.y)
    shown.current = { x, y, size }
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height)
  }, -1)

  return null
}
