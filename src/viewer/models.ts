// The model files and when each is loaded. The start needs only the skin (Mannequin.tsx). Opening a part
// of the body brings that part's model first, then the rest: the parts around it, and the nerves and
// ligaments that the pain search looks at. The vessels come when they are shown, and the attachment
// patches (Viewer.tsx) when a muscle is.

// The bones and muscles; the left side is mirrored from the right.
export const BODY_MODELS = ['lower-limb', 'upper-limb', 'trunk', 'head-neck'] as const
export type BodyModel = (typeof BODY_MODELS)[number]
// vessels: the heart and the vessels of the trunk, head and neck. nerves-ligaments: the nerves and
// ligaments of the same parts. Both hold both sides, so they are not mirrored.
export type ModelName = BodyModel | 'vessels' | 'nerves-ligaments'

// Relative to the page (base './' in vite.config.ts), so the models load under the GitHub Pages path too.
export const modelUrl = (name: ModelName | 'attachments' | 'skin') => `${import.meta.env.BASE_URL}models/${name}.glb`

type Needs = {
  anatomy: boolean
  dancing: boolean
  vessels: boolean
  // The model of the part of the body opened, when known.
  first?: BodyModel
}

export function modelsNeeded({ anatomy, dancing, vessels }: Needs): ModelName[] {
  if (!anatomy) return dancing ? [...BODY_MODELS] : []
  return [...BODY_MODELS, 'nerves-ligaments', ...(vessels ? (['vessels'] as const) : [])]
}

// What to load now: everything needed, but the part opened on its own until it is there. Models
// already loaded stay.
export function modelsToLoad(needs: Needs, loaded: ModelName[]): ModelName[] {
  const needed = modelsNeeded(needs)
  const first = needs.anatomy ? needs.first : undefined
  const now = first && !loaded.includes(first) ? [first] : needed
  return [...new Set([...loaded, ...now])]
}
