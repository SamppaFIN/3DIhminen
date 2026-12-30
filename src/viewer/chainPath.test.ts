import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { referredPath, tissuePath } from './chainPath'

const strip = (from: Vector3, to: Vector3, n = 60) => Array.from({ length: n + 1 }, (_, i) => from.clone().lerp(to, i / n))

describe('tissuePath', () => {
  // A sole that runs back to the heel, and a tendon that rises from the heel to a calf muscle.
  const sole = strip(new Vector3(0, 0, 0.15), new Vector3(0, 0, 0))
  const tendon = strip(new Vector3(0, 0.005, 0), new Vector3(0, 0.2, 0))
  const calf = strip(new Vector3(0, 0.21, 0), new Vector3(0, 0.4, 0))
  const lines = tissuePath(new Vector3(0, 0, 0.1), [sole, tendon, calf])

  it('has one line per structure, each starting where the last one ended', () => {
    expect(lines).toHaveLength(3)
    expect(lines[0][0].toArray()).toEqual([0, 0, 0.1])
    expect(lines[1][0].distanceTo(lines[0].at(-1)!)).toBeLessThan(1e-6)
    expect(lines[2][0].distanceTo(lines[1].at(-1)!)).toBeLessThan(1e-6)
  })

  it('goes from one structure to the next where they meet and ends in the belly of the muscle', () => {
    expect(lines[0].at(-1)!.length()).toBeLessThan(0.01)
    expect(lines[1].at(-1)!.y).toBeCloseTo(0.2, 2)
    expect(lines[2].at(-1)!.y).toBeCloseTo(0.305, 2)
  })

  it('follows a bend in the tissue instead of cutting straight across', () => {
    const bent = [...strip(new Vector3(0, 0, 0), new Vector3(0.1, 0, 0)), ...strip(new Vector3(0.1, 0, 0), new Vector3(0.1, 0.1, 0))]
    const [line] = tissuePath(new Vector3(0, 0, 0), [bent, [new Vector3(0.1, 0.1, 0)]])
    const middle = line[Math.floor(line.length / 2)]
    // The straight line would pass 0.05 from the tissue at the middle.
    expect(Math.min(...bent.map((p) => p.distanceTo(middle)))).toBeLessThan(0.03)
  })
})

describe('referredPath', () => {
  it('rises out of the body between the pain point and the muscle', () => {
    const pain = new Vector3(0, 0, 0)
    const [line] = referredPath(pain, new Vector3(0, 0, 1), strip(new Vector3(0, 0.3, 0), new Vector3(0, 0.5, 0)))
    expect(line[0].toArray()).toEqual([0, 0, 0])
    expect(line.at(-1)!.y).toBeCloseTo(0.4, 2)
    expect(line[24].z).toBeGreaterThan(0.05)
  })
})
