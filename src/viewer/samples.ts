import { Box3, Color, Mesh, type Object3D, Vector3 } from 'three'
import type { Side } from './mirror'

// Points on the surface of model parts, in metres in the model frame: what the name labels point at
// (Callouts.tsx) and the chain's path runs along (ChainPath.tsx).
export type Sample = { point: Vector3; normal: Vector3 }

// Enough for a label or a path; the largest meshes have tens of thousands of vertices.
const MAX_SAMPLES = 500
// The cosine of the widest angle from straight out at which skin counts as the outer surface.
const OUTWARD = 0.5

export function sampleMeshes(meshes: Mesh[], keep?: (mesh: Mesh, index: number) => boolean): Sample[] {
  const total = meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0)
  const stride = Math.max(1, Math.floor(total / MAX_SAMPLES))
  const samples: Sample[] = []
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position')
    const normal = mesh.geometry.getAttribute('normal')
    mesh.updateWorldMatrix(true, false)
    for (let i = 0; i < position.count; i += stride) {
      if (keep && !keep(mesh, i)) continue
      samples.push({
        point: new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
        normal: normal
          ? new Vector3().fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld)
          : new Vector3(0, 0, 1),
      })
    }
  }
  return samples
}

function meshesIn(object: Object3D): Mesh[] {
  const meshes: Mesh[] = []
  object.traverse((child) => {
    if (child instanceof Mesh && !child.userData.isHalo) meshes.push(child)
  })
  return meshes
}

// The parts with these node names; parts on both sides (mirror.ts) only on `side`.
export function sampleParts(root: Object3D, names: string[], side: Side): Sample[] {
  const wanted = new Set(names)
  const meshes: Mesh[] = []
  root.traverse((object) => {
    if (!wanted.has(object.userData.name) || (object.userData.side ?? side) !== side) return
    meshes.push(...meshesIn(object))
  })
  return sampleMeshes([...new Set(meshes)])
}

// The skin of a body area of the whole-body figure (Mannequin.tsx). The skin has an inner surface
// too, and narrow walls between the two at the edges of its regions. They would face the camera from
// the far side of the body, so only points that clearly face away from the middle of the body
// (paired: of the limb) are kept.
export function sampleSkin(skin: Object3D, area: string, side: Side, paired: boolean): Sample[] {
  const meshes: Mesh[] = []
  skin.traverse((object) => {
    if (object.userData.area === area && object.userData.side === side) meshes.push(...meshesIn(object))
  })
  const samples = sampleMeshes([...new Set(meshes)])
  const middle = new Vector3()
  if (paired) new Box3().setFromPoints(samples.map((s) => s.point)).getCenter(middle)
  return samples.filter(({ point, normal }) => {
    const outward = point.clone().sub(middle).setY(0).normalize()
    return outward.dot(normal) > OUTWARD
  })
}

// The origin (red) or insertion (blue) patches of the attachments model, told apart by their vertex
// colours. The model has the right side; the left is its mirror image.
export function sampleAttachments(attachments: Object3D, names: string[], kind: 'origin' | 'insertion', side: Side): Sample[] {
  const meshes: Mesh[] = []
  for (const node of attachments.children) if (names.includes(node.userData.name)) meshes.push(...meshesIn(node))
  const color = new Color()
  const samples = sampleMeshes(meshes, (mesh, i) => {
    const attribute = mesh.geometry.getAttribute('color')
    if (!attribute) return false
    color.fromBufferAttribute(attribute, i)
    return kind === 'origin' ? color.r > color.b : color.b > color.r
  })
  if (side === 'left') {
    for (const { point, normal } of samples) {
      point.x *= -1
      normal.x *= -1
    }
  }
  return samples
}
