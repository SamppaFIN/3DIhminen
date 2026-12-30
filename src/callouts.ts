import type { Vector3 } from 'three'
import { AREAS } from './areas'
import { type Structure, structures } from './data/connections'
import type { LayerPart } from './data/layerParts'
import type { Muscle } from './data/muscles'
import { refName } from './labels'
import { hasSide } from './places'
import type { DistantSource, PainSources, StructureLinks } from './search/painSearch'
import type { BodyArea } from './viewer/body'
import type { Side } from './viewer/mirror'
import type { PainPoint } from './viewer/PainPicker'
import { REGION_NAMES } from './viewer/regions'

// What the name labels on the model say, where they point and what a press opens. The panel lists
// the same things, so the labels never are the only way to them.

export type CalloutAnchor =
  | { point: Vector3; normal: Vector3 }
  | { step: number }
  | { area: BodyArea; side: Side }
  | { attachment: 'origin' | 'insertion'; meshes: string[] }
  | { meshes: string[] }

export type CalloutTarget =
  | { kind: 'muscle' | 'structure' | 'chain'; id: string }
  | { kind: 'area'; area: BodyArea; side: Side }

export type Callout = {
  id: string
  label: string
  tone: 'pain' | 'local' | 'distant' | 'tissue' | 'origin' | 'insertion' | 'area'
  anchor: CalloutAnchor
  // The number of a chain's step.
  step?: number
  opens?: CalloutTarget
}

const muscleCallout = (muscle: Muscle, tone: Callout['tone'], kind: 'muscle' | 'chain' = 'muscle'): Callout => ({
  id: `muscle:${muscle.id}`,
  label: muscle.name.fi,
  tone,
  anchor: { meshes: muscle.meshes },
  opens: { kind, id: muscle.id },
})

const structureCallout = (structure: Structure): Callout => ({
  id: `structure:${structure.id}`,
  label: structure.name.fi,
  tone: 'tissue',
  anchor: { meshes: structure.meshes },
  opens: { kind: 'structure', id: structure.id },
})

// The figure's areas: the arm on its right side, the rest on its left, so both columns are used.
const ARM = new Set<BodyArea>(['shoulder', 'upper_arm', 'elbow', 'forearm', 'wrist', 'hand'])
export const AREA_CALLOUTS: Callout[] = AREAS.map(({ id, label }) => {
  const side: Side = ARM.has(id) ? 'right' : 'left'
  return {
    id: `area:${id}`,
    label,
    tone: 'area',
    anchor: { area: id, side },
    opens: { kind: 'area', area: id, side: hasSide(id) ? side : 'right' },
  }
})

const painCallout = (pain: PainPoint): Callout => ({
  id: 'pain',
  label: REGION_NAMES[pain.region],
  tone: 'pain',
  anchor: { point: pain.point, normal: pain.normal },
})

export function painCallouts(pain: PainPoint, { local, localStructures, distant }: PainSources): Callout[] {
  return [
    painCallout(pain),
    ...local.map((m) => muscleCallout(m, 'local')),
    ...distant.map((d) => muscleCallout(d.muscle, 'distant', 'chain')),
    ...localStructures.map(structureCallout),
  ]
}

// The steps lit so far, numbered as in the panel.
export function chainCallouts(pain: PainPoint, steps: string[], lit: number): Callout[] {
  return steps.slice(0, lit).map((ref, i) => {
    if (i === 0) return { ...painCallout(pain), step: 1 }
    const [kind, id] = ref.split(':')
    return {
      id: ref,
      label: refName(ref),
      tone: kind === 'muscle' ? 'distant' : 'tissue',
      anchor: { step: i },
      step: i + 1,
      opens: { kind: kind === 'muscle' ? 'muscle' : 'structure', id },
    }
  })
}

export function muscleCallouts(muscle: Muscle, linked: Structure[], connected: DistantSource[]): Callout[] {
  const meshes = muscle.attachmentMeshes ?? []
  return [
    { id: 'origin', label: 'Origo', tone: 'origin', anchor: { attachment: 'origin', meshes } },
    { id: 'insertion', label: 'Insertio', tone: 'insertion', anchor: { attachment: 'insertion', meshes } },
    ...linked.map(structureCallout),
    ...connected.map((c) => muscleCallout(c.muscle, 'distant')),
  ]
}

export function structureCallouts(structure: Structure, links: StructureLinks): Callout[] {
  return [
    { ...structureCallout(structure), opens: undefined },
    ...links.muscles.map((c) => muscleCallout(c.muscle, 'distant')),
    ...links.structures.map(({ structure: next }) => structureCallout(structures.find((s) => s.id === next.id)!)),
  ]
}

export function partCallouts(part: LayerPart): Callout[] {
  return [{ id: `part:${part.id}`, label: part.name.fi, tone: 'tissue', anchor: { meshes: part.meshes } }]
}
