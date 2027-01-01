import { describe, expect, it } from 'vitest'
import {
  chainSteps,
  connectedMuscles,
  EVIDENCE_ORDER,
  findPainSources,
  linkedStructures,
  structureLinks,
  weakestEvidence,
} from './painSearch'

const ids = (muscles: { id: string }[]) => muscles.map((m) => m.id)

describe('structureLinks and linkedStructures', () => {
  it('lists the muscles that pull on a tendon and the structures it continues into', () => {
    const links = structureLinks('calcaneal_tendon')
    expect(ids(links.muscles.map((d) => d.muscle))).toEqual(expect.arrayContaining(['gastrocnemius', 'soleus', 'plantaris']))
    expect(links.structures.map((s) => s.structure.id)).toEqual(['plantar_aponeurosis'])
  })

  it('reaches muscles through another structure, but not on past a muscle', () => {
    const links = structureLinks('plantar_aponeurosis')
    const gastrocnemius = links.muscles.find((d) => d.muscle.id === 'gastrocnemius')
    expect(gastrocnemius?.refs).toEqual(['structure:plantar_aponeurosis', 'structure:calcaneal_tendon', 'muscle:gastrocnemius'])
    expect(links.muscles.every((d) => d.refs.slice(1, -1).every((ref) => ref.startsWith('structure:')))).toBe(true)
  })

  it('lists the fascia a fascia continues into, but no muscles through that continuity', () => {
    const links = structureLinks('fascia_lata')
    expect(links.structures.map((s) => s.structure.id)).toEqual(
      expect.arrayContaining(['crural_fascia', 'iliotibial_tract', 'lateral_femoral_intermuscular_septum']),
    )
    expect(links.muscles).toEqual([])
  })

  it('does not follow continuity in the pain search or between muscles', () => {
    // The fascia lata wraps the whole thigh: it must not lead to the muscles on the iliotibial tract.
    expect(findPainSources(['Fascia lata.r'], 'thigh_lateral').distant).toEqual([])
    expect(ids(connectedMuscles('tensor_fasciae_latae').map((d) => d.muscle))).not.toContain('flexor_hallucis_longus')
    expect(connectedMuscles('biceps_brachii').every((d) => d.path.every((c) => c.type !== 'continuous'))).toBe(true)
  })

  it('lists the tendons and fascia a muscle attaches to', () => {
    expect(linkedStructures('gastrocnemius').map((s) => s.id)).toEqual(['calcaneal_tendon'])
    expect(linkedStructures('flexor_digitorum_brevis').map((s) => s.id)).toEqual(['plantar_aponeurosis'])
  })
})

describe('findPainSources', () => {
  it('leads from the sole through the plantar fascia and Achilles tendon to the calf muscles', () => {
    const { local, distant } = findPainSources(['Plantar aponeurosis.r', 'Flexor digitorum brevis.r'], 'sole')
    expect(ids(local)).toEqual(['flexor_digitorum_brevis'])

    const gastrocnemius = distant.find((d) => d.muscle.id === 'gastrocnemius')
    expect(gastrocnemius?.refs).toEqual([
      'structure:plantar_aponeurosis',
      'structure:calcaneal_tendon',
      'muscle:gastrocnemius',
    ])
    expect(gastrocnemius?.path.map((c) => c.id)).toEqual([
      'calcaneal-tendon-plantar-aponeurosis',
      'gastrocnemius-calcaneal-tendon',
    ])
    expect(ids(distant.map((d) => d.muscle))).toEqual(expect.arrayContaining(['soleus', 'plantaris', 'abductor_hallucis']))
  })

  it('lists stronger evidence first, then shorter chains', () => {
    const { distant } = findPainSources(['Calcaneal tendon.r'], 'heel')
    const order = distant.map((d) => [EVIDENCE_ORDER.indexOf(weakestEvidence(d.path)), d.path.length])
    expect(order).toEqual([...order].sort((a, b) => a[0] - b[0] || a[1] - b[1]))
    expect(weakestEvidence(distant.at(-1)!.path)).toBe('contested')
  })

  it('does not repeat local muscles among the distant ones', () => {
    const { local, distant } = findPainSources(['Plantar aponeurosis.r', 'Abductor hallucis.r'], 'sole')
    expect(ids(local)).toEqual(['abductor_hallucis'])
    expect(ids(distant.map((d) => d.muscle))).not.toContain('abductor_hallucis')
  })

  it('adds referred pain for the region', () => {
    const { distant } = findPainSources([], 'heel')
    const quadratus = distant.find((d) => d.muscle.id === 'quadratus_plantae')
    expect(quadratus?.refs).toEqual(['region:heel', 'muscle:quadratus_plantae'])
    expect(quadratus?.path[0].type).toBe('referred_pain')
  })

  it.each([
    ['knee front', 'Quadriceps common tendon and patellar ligament.r', ['rectus_femoris', 'vastus_lateralis', 'vastus_intermedius', 'vastus_medialis']],
    ['inner knee', 'Pes anserinus common tendon.r', ['sartorius', 'gracilis', 'semitendinosus']],
    ['outer thigh', 'Iliotibial tract.r', ['tensor_fasciae_latae', 'gluteus_maximus']],
  ] as const)('leads from the %s through its tendon to the muscles that pull on it', (_, mesh, muscles) => {
    const { distant } = findPainSources([mesh], 'knee')
    expect(ids(distant.map((d) => d.muscle)).sort()).toEqual([...muscles].sort())
  })

  it('does not trace calf or knee-pit pain on to the foot muscles', () => {
    for (const region of ['popliteal', 'calf'] as const) {
      const { distant } = findPainSources(['Medial head of gastrocnemius.r'], region)
      // Referred pain has its own sources and is not a chain.
      const chains = distant.filter((d) => d.path[0].type !== 'referred_pain')
      expect(ids(chains.map((d) => d.muscle))).toEqual([])
    }
  })

  it('lists referred pain shown in an experiment before contested findings', () => {
    const { distant } = findPainSources([], 'shoulder')
    expect(distant.map((d) => weakestEvidence(d.path))).toEqual(['experimental', 'experimental', 'contested'])
    expect(ids(distant.map((d) => d.muscle))).toEqual(['infraspinatus', 'supraspinatus', 'subscapularis'])
  })

  it('does not continue a chain past a muscle', () => {
    const { distant } = findPainSources(['Plantar aponeurosis.r', 'Quadratus plantae muscle.r'], 'sole')
    for (const { refs } of distant) {
      expect(refs.slice(0, -1).filter((ref) => ref.startsWith('muscle:'))).toEqual([])
    }
  })

  it('finds nothing next to a bone without connections', () => {
    expect(findPainSources(['Tibia.r'], 'shin')).toEqual({ local: [], localStructures: [], localParts: [], distant: [] })
  })

  it('lists the tendons, fascia, nerves and ligaments at the pain point too, but not the vessels', () => {
    const { localStructures, localParts } = findPainSources(
      ['Plantar aponeurosis.r', 'Fibular artery.r', 'Common tendon sheath of fibularis muscles.r', 'Common fibular nerve.r', 'Common fibular nerve.r'],
      'foot_lateral',
    )
    expect(ids(localStructures)).toEqual(['plantar_aponeurosis'])
    // Nerves first, then ligaments and bursae; each part once.
    expect(ids(localParts)).toEqual(['common_fibular_nerve', 'common_tendon_sheath_of_fibularis_muscles'])
  })
})

describe('connectedMuscles', () => {
  it('links the calf muscles through the Achilles tendon', () => {
    const connected = connectedMuscles('gastrocnemius')
    expect(ids(connected.map((c) => c.muscle)).sort()).toEqual(['plantaris', 'soleus'])
    expect(connected[0].refs).toEqual(['muscle:gastrocnemius', 'structure:calcaneal_tendon', connected[0].refs[2]])
  })

  it('links muscles that attach to each other directly', () => {
    expect(ids(connectedMuscles('quadratus_plantae').map((c) => c.muscle))).toContain('flexor_digitorum_longus')
  })

  it('finds nothing for a muscle without connections', () => {
    expect(connectedMuscles('popliteus')).toEqual([])
  })
})

describe('chainSteps', () => {
  it('starts an anatomical chain from the pain region', () => {
    const { distant } = findPainSources(['Plantar aponeurosis.r'], 'sole')
    const gastrocnemius = distant.find((d) => d.muscle.id === 'gastrocnemius')!
    const { steps, links } = chainSteps(gastrocnemius, 'sole')
    expect(steps).toEqual([
      'region:sole',
      'structure:plantar_aponeurosis',
      'structure:calcaneal_tendon',
      'muscle:gastrocnemius',
    ])
    expect(links.map((c) => c?.id ?? null)).toEqual([
      null,
      'calcaneal-tendon-plantar-aponeurosis',
      'gastrocnemius-calcaneal-tendon',
    ])
  })

  it('keeps a referred-pain chain as it is', () => {
    const { distant } = findPainSources([], 'heel')
    const quadratus = distant.find((d) => d.muscle.id === 'quadratus_plantae')!
    const { steps, links } = chainSteps(quadratus, 'heel')
    expect(steps).toEqual(['region:heel', 'muscle:quadratus_plantae'])
    expect(links.map((c) => c?.type)).toEqual(['referred_pain'])
  })
})
