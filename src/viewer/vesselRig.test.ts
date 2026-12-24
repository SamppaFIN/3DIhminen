import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { type Joints, type Region, segmentWeights } from './vesselRig'

// Joint heights of the models' skeleton (Skeleton.tsx), metres.
const JOINTS: Joints = { hip: 0.859, knee: 0.435, ankle: 0.068, shoulder: 1.38, elbow: 1.108, wrist: 0.857, waist: 1.14, neck: 1.452 }

const weights = (x: number, y: number, region: Region) => segmentWeights(new Vector3(x, y, 0), region, JOINTS)

describe('segmentWeights', () => {
  it('gives every point weights that sum to 1', () => {
    for (const region of ['leg', 'arm', 'axial'] as const) {
      for (let y = 0; y < 1.8; y += 0.01) {
        for (const x of [-0.25, -0.15, -0.08, -0.02, 0.02, 0.08, 0.15, 0.25]) {
          const total = Object.values(weights(x, y, region)).reduce((sum, w) => sum + (w ?? 0), 0)
          expect(total).toBeCloseTo(1, 6)
        }
      }
    }
  })

  it('moves a vessel well inside a segment with that segment only', () => {
    expect(weights(-0.08, 0.25, 'leg')).toEqual({ shin: 1 })
    expect(weights(-0.25, 1.0, 'arm')).toEqual({ forearm: 1 })
    expect(weights(0, 1.25, 'axial')).toEqual({ torso: 1 })
    expect(weights(0.03, 1.6, 'axial')).toEqual({ head: 1 })
  })

  it('shares a vessel that crosses a joint between the segments on either side', () => {
    const knee = weights(-0.08, JOINTS.knee, 'leg')
    expect(knee.thigh).toBeCloseTo(0.5)
    expect(knee.shin).toBeCloseTo(0.5)
    const elbow = weights(-0.22, JOINTS.elbow, 'arm')
    expect(elbow.upperArm).toBeCloseTo(0.5)
    expect(elbow.forearm).toBeCloseTo(0.5)
  })

  it('keeps the pelvic vessels with the pelvis and the chest wall vessels with the torso', () => {
    expect(weights(-0.02, 0.84, 'leg').pelvis).toBeGreaterThan(0.9)
    expect(weights(-0.1, 1.3, 'arm')).toEqual({ torso: 1 })
  })

  it('moves the inner thigh and arm vessels with the limb, though they lie close to the trunk', () => {
    // The great saphenous vein on the inner thigh; the brachial artery on the inner arm.
    expect(weights(-0.02, 0.6, 'leg')).toEqual({ thigh: 1 })
    expect(weights(-0.155, 1.25, 'arm')).toEqual({ upperArm: 1 })
  })
})
