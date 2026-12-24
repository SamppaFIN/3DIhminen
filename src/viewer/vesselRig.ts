import {
  Bone,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three'

// The dancing skeleton's blood vessels (S13.3). The vessels of all models are merged into one
// skinned mesh whose bones ride the skeleton's segments, so a vessel that crosses a joint bends
// with it instead of tearing apart. Each vertex is shared between the segments on either side of
// the nearest joint, blended over a short band around the joint. The arteries swell on each beat
// and the heart's chambers contract.

export type Segment = 'pelvis' | 'torso' | 'head' | 'thigh' | 'shin' | 'foot' | 'upperArm' | 'forearm' | 'hand'
export type BodySide = 'right' | 'left'
// Which skeleton a vessel's model belongs to: the leg's, the arm's, or only the spine's.
export type Region = 'leg' | 'arm' | 'axial'

// Heights of the joints (metres) and how far out the arm starts, from the skeleton's bones.
export type Joints = {
  hip: number
  knee: number
  ankle: number
  shoulder: number
  elbow: number
  wrist: number
  // The joint between the pelvis and torso segments, and between the torso and head.
  waist: number
  neck: number
}

// Half-widths of the blend bands around each joint (metres).
const BAND = { hip: 0.05, knee: 0.04, ankle: 0.03, shoulder: 0.04, elbow: 0.04, wrist: 0.03, waist: 0.05, neck: 0.03 }
// Distance from the midline over which a vessel passes from the trunk into the limb (metres): the
// pelvic vessels stay with the pelvis and the chest wall's vessels with the torso. This holds only
// near the hip and the armpit; further down everything in a limb's model is limb (the great
// saphenous vein runs close to the midline on the inner thigh).
const LEG_OUT: [number, number] = [0.03, 0.05]
const ARM_OUT: [number, number] = [0.12, 0.155]
// How far below the hip and above the elbow the limb takes all its vessels (metres).
const LEG_ALL = 0.08
const ARM_ALL = 0.1

// Artery wall swell on a beat, and the heart's contraction (metres along the surface normal).
const ARTERY_PULSE = 0.0008
const HEART_PULSE = -0.004
const HEART = /^(Left|Right) (atrium|ventricle)$/
const VEIN = /vein|venous|sinus/i

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}
// 1 below the joint, 0 above, blended across the band.
const below = (y: number, joint: number, band: number) => 1 - smooth(joint - band, joint + band, y)

// The segments a point moves with, and their weights (summing to 1).
export function segmentWeights(point: Vector3, region: Region, joints: Joints): Partial<Record<Segment, number>> {
  const { y } = point
  const out = Math.abs(point.x)
  const weights: Partial<Record<Segment, number>> = {}
  const add = (segment: Segment, weight: number) => {
    if (weight > 1e-4) weights[segment] = (weights[segment] ?? 0) + weight
  }

  let limb = 0
  if (region === 'leg') {
    limb = Math.max(smooth(...LEG_OUT, out), below(y, joints.hip - LEG_ALL, 0.03)) * below(y, joints.hip, BAND.hip)
    const knee = below(y, joints.knee, BAND.knee)
    const ankle = below(y, joints.ankle, BAND.ankle)
    add('thigh', limb * (1 - knee))
    add('shin', limb * knee * (1 - ankle))
    add('foot', limb * knee * ankle)
  } else if (region === 'arm') {
    limb = Math.max(smooth(...ARM_OUT, out), below(y, joints.elbow + ARM_ALL, 0.02)) * below(y, joints.shoulder, BAND.shoulder)
    const elbow = below(y, joints.elbow, BAND.elbow)
    const wrist = below(y, joints.wrist, BAND.wrist)
    add('upperArm', limb * (1 - elbow))
    add('forearm', limb * elbow * (1 - wrist))
    add('hand', limb * elbow * wrist)
  }
  const waist = below(y, joints.waist, BAND.waist)
  const neck = below(y, joints.neck, BAND.neck)
  add('pelvis', (1 - limb) * waist)
  add('torso', (1 - limb) * (1 - waist) * neck)
  add('head', (1 - limb) * (1 - waist) * (1 - neck))
  return weights
}

export type VesselSource = { scene: Object3D; region: Region; mirror: boolean }

const leftName = (name: string) => name.replace(/\.r(\.?)$/, '.l$1')
const MIDLINE_TOLERANCE = 0.005
const MIRROR = new Matrix4().makeScale(-1, 1, 1)

type Piece = { mesh: Mesh; matrix: Matrix4; region: Region; color: Color; pulse: number }

// The vessel meshes of each model with their world matrices; a mirrored copy of the right side's
// vessels where the model holds the right side only (as in mirror.ts).
function pieces(sources: VesselSource[]): Piece[] {
  const result: Piece[] = []
  for (const { scene, region, mirror } of sources) {
    scene.updateMatrixWorld(true)
    const group = scene.children.find((child) => child.userData.name === 'Vessels')
    if (!group) continue
    const names = new Set(group.children.map((part) => part.userData.name as string))
    for (const part of group.children) {
      const name: string = part.userData.name ?? ''
      const copy =
        mirror && !(leftName(name) !== name && names.has(leftName(name))) && new Box3().setFromObject(part).max.x <= MIDLINE_TOLERANCE
      const pulse = HEART.test(name) ? HEART_PULSE : VEIN.test(name) ? 0 : ARTERY_PULSE
      part.traverse((object) => {
        if (!(object instanceof Mesh)) return
        const color = (object.material as MeshStandardMaterial).color.clone()
        result.push({ mesh: object, matrix: object.matrixWorld.clone(), region, color, pulse })
        if (copy) result.push({ mesh: object, matrix: MIRROR.clone().multiply(object.matrixWorld), region, color, pulse })
      })
    }
  }
  return result
}

export type VesselRig = { mesh: SkinnedMesh; material: MeshStandardMaterial; beat: { value: number } }

// `groupOf` gives the skeleton's group for a segment and side; each group's origin is its joint.
export function buildVessels(
  sources: VesselSource[],
  joints: Joints,
  groupOf: (segment: Segment, side: BodySide) => Group,
  root: Object3D,
): VesselRig {
  // One bone per segment and side, at the segment's joint; the spine's segments are shared.
  const bones: Bone[] = []
  const boneIndex = new Map<Group, number>()
  const indexOf = (segment: Segment, side: BodySide) => {
    const group = groupOf(segment, side)
    let index = boneIndex.get(group)
    if (index === undefined) {
      const bone = new Bone()
      group.add(bone)
      index = bones.push(bone) - 1
      boneIndex.set(group, index)
    }
    return index
  }

  const parts = pieces(sources)
  let vertices = 0
  let indices = 0
  for (const { mesh } of parts) {
    vertices += mesh.geometry.attributes.position.count
    indices += mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count
  }
  const position = new Float32Array(vertices * 3)
  const normal = new Float32Array(vertices * 3)
  const color = new Float32Array(vertices * 3)
  const pulse = new Float32Array(vertices)
  const skinIndex = new Uint16Array(vertices * 4)
  const skinWeight = new Float32Array(vertices * 4)
  const index = new Uint32Array(indices)

  const point = new Vector3()
  const normalMatrix = new Matrix3()
  let v = 0
  let i = 0
  for (const { mesh, matrix, region, color: tint, pulse: swell } of parts) {
    const { attributes, index: meshIndex } = mesh.geometry
    normalMatrix.getNormalMatrix(matrix)
    const first = v
    for (let k = 0; k < attributes.position.count; k++, v++) {
      point.fromBufferAttribute(attributes.position as BufferAttribute, k).applyMatrix4(matrix)
      point.toArray(position, v * 3)
      const weights = Object.entries(segmentWeights(point, region, joints))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
      const total = weights.reduce((sum, [, w]) => sum + w, 0)
      const side: BodySide = point.x < 0 ? 'right' : 'left'
      weights.forEach(([segment, w], slot) => {
        skinIndex[v * 4 + slot] = indexOf(segment as Segment, side)
        skinWeight[v * 4 + slot] = w / total
      })
      point.fromBufferAttribute(attributes.normal as BufferAttribute, k).applyMatrix3(normalMatrix).normalize()
      point.toArray(normal, v * 3)
      tint.toArray(color, v * 3)
      pulse[v] = swell
    }
    // A mirrored copy turns its triangles inside out; reverse their winding.
    const flip = matrix.determinant() < 0
    const count = meshIndex?.count ?? attributes.position.count
    for (let k = 0; k < count; k += 3) {
      const a = meshIndex ? meshIndex.getX(k) : k
      const b = meshIndex ? meshIndex.getX(k + 1) : k + 1
      const c = meshIndex ? meshIndex.getX(k + 2) : k + 2
      index[i++] = first + a
      index[i++] = first + (flip ? c : b)
      index[i++] = first + (flip ? b : c)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  geometry.setAttribute('pulse', new BufferAttribute(pulse, 1))
  geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4))
  geometry.setIndex(new BufferAttribute(index, 1))

  const beat = { value: 0 }
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, transparent: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.beat = beat
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pulse;\nuniform float beat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * pulse * beat;')
  }

  const mesh = new SkinnedMesh(geometry, material)
  // The bones move the vessels far from where they were bound; skip the stale bounds check.
  mesh.frustumCulled = false
  root.add(mesh)
  // Bound in the skeleton's resting pose, before the dance moves it.
  root.updateMatrixWorld(true)
  mesh.bind(new Skeleton(bones))
  return { mesh, material, beat }
}
