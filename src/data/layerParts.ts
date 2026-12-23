import ligamentsJson from './ligaments.json'
import nervesJson from './nerves.json'
import vesselsJson from './vessels.json'

// The parts of the vessel, nerve and ligament layers (the models' Vessels, Nerves and Ligaments groups).
export type PartLayer = 'vessels' | 'nerves' | 'ligaments'
// name.la is missing when TA2 has no term for the model's part (schema/layer-part.schema.json).
export type LayerPart = {
  id: string
  meshes: string[]
  name: { fi: string; la?: string }
  sources: string[]
  layer: PartLayer
}

// What one part of each layer is called, e.g. in the search results.
export const PART_KINDS: Record<PartLayer, string> = {
  vessels: 'verisuoni',
  nerves: 'hermo',
  ligaments: 'nivelside tai limapussi',
}

export const layerParts: LayerPart[] = [
  ...vesselsJson.map((p) => ({ ...p, layer: 'vessels' as const })),
  ...nervesJson.map((p) => ({ ...p, layer: 'nerves' as const })),
  ...ligamentsJson.map((p) => ({ ...p, layer: 'ligaments' as const })),
]
export const partByMesh = new Map(layerParts.flatMap((p) => p.meshes.map((mesh) => [mesh, p] as const)))

function normalize(text: string): string {
  return text.toLocaleLowerCase('fi').replace(/\s+/g, ' ').trim()
}

// Matches Finnish and Latin names like searchStructures: earlier matches first, then alphabetical.
export function searchLayerParts(query: string): LayerPart[] {
  const q = normalize(query)
  if (!q) return []
  return layerParts
    .map((part) => {
      const names = [part.name.fi, part.name.la ?? '']
      const found = names.map((name) => normalize(name).indexOf(q)).filter((p) => p >= 0)
      return { part, rank: found.length > 0 ? Math.min(...found) : -1 }
    })
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.part.name.fi.localeCompare(b.part.name.fi, 'fi'))
    .map(({ part }) => part)
}
