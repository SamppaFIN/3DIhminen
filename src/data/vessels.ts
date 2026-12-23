import vesselsJson from './vessels.json'

// name.la is missing when TA2 has no term for the model's vessel (schema/vessel.schema.json).
export type Vessel = { id: string; meshes: string[]; name: { fi: string; la?: string }; sources: string[] }

export const vessels: Vessel[] = vesselsJson
export const vesselByMesh = new Map(vessels.flatMap((v) => v.meshes.map((mesh) => [mesh, v] as const)))

function normalize(text: string): string {
  return text.toLocaleLowerCase('fi').replace(/\s+/g, ' ').trim()
}

// Matches Finnish and Latin names like searchStructures: earlier matches first, then alphabetical.
export function searchVessels(query: string): Vessel[] {
  const q = normalize(query)
  if (!q) return []
  return vessels
    .map((vessel) => {
      const names = [vessel.name.fi, vessel.name.la ?? '']
      const found = names.map((name) => normalize(name).indexOf(q)).filter((p) => p >= 0)
      return { vessel, rank: found.length > 0 ? Math.min(...found) : -1 }
    })
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.vessel.name.fi.localeCompare(b.vessel.name.fi, 'fi'))
    .map(({ vessel }) => vessel)
}
