import { describe, expect, it } from 'vitest'
import { modelsNeeded, modelsToLoad } from './models'

const figure = { anatomy: false, dancing: false, vessels: false }
const anatomy = { ...figure, anatomy: true }

describe('which models are loaded', () => {
  it('loads none for the whole-body figure, and the bones for its dance', () => {
    expect(modelsToLoad(figure, [])).toEqual([])
    expect(modelsToLoad({ ...figure, dancing: true }, [])).toEqual(['lower-limb', 'upper-limb', 'trunk', 'head-neck'])
  })

  it('loads the part opened on its own first, then the rest', () => {
    expect(modelsToLoad({ ...anatomy, first: 'trunk' }, [])).toEqual(['trunk'])
    expect(new Set(modelsToLoad({ ...anatomy, first: 'trunk' }, ['trunk']))).toEqual(new Set(modelsNeeded(anatomy)))
  })

  it('loads everything at once when the part is not known', () => {
    expect(modelsToLoad(anatomy, [])).toEqual(modelsNeeded(anatomy))
  })

  it('needs the nerves and ligaments for the pain search, but the vessels only when shown', () => {
    expect(modelsNeeded(anatomy)).toContain('nerves-ligaments')
    expect(modelsNeeded(anatomy)).not.toContain('vessels')
    expect(modelsNeeded({ ...anatomy, vessels: true })).toContain('vessels')
  })

  it('keeps what is loaded', () => {
    expect(modelsToLoad(figure, ['trunk', 'vessels'])).toEqual(['trunk', 'vessels'])
  })
})
