import { describe, expect, it } from 'vitest'
import { DANCE_STYLES, type DanceStyle, mixPoses, type Pose } from './dances'

const values = (pose: Pose): number[] =>
  [pose.lift, ...pose.pelvis, ...pose.torso, ...pose.head, pose.jaw].concat(
    ...(['right', 'left'] as const).flatMap((side) => Object.values(pose[side]).flat()),
  )

const styles = Object.keys(DANCE_STYLES) as DanceStyle[]
// Sixty frames a second over eight bars of the slowest style.
const frames = (style: DanceStyle) => {
  const { tempo, pose } = DANCE_STYLES[style]
  return Array.from({ length: 60 * 16 }, (_, i) => pose((i / 60) * tempo * Math.PI))
}

describe('dance styles', () => {
  it('offers at least three styles', () => {
    expect(styles.length).toBeGreaterThanOrEqual(3)
  })

  it.each(styles)('%s keeps every angle within half a turn', (style) => {
    for (const pose of frames(style)) {
      for (const value of values(pose)) {
        expect(Number.isFinite(value)).toBe(true)
        expect(Math.abs(value)).toBeLessThan(Math.PI)
      }
    }
  })

  it.each(styles)('%s moves without jumps from one frame to the next', (style) => {
    const poses = frames(style)
    for (let i = 1; i < poses.length; i++) {
      const before = values(poses[i - 1])
      const step = Math.max(...values(poses[i]).map((value, j) => Math.abs(value - before[j])))
      expect(step).toBeLessThan(0.5)
    }
  })

  it('the robot holds its pose between the ticks', () => {
    const { pose } = DANCE_STYLES.robot
    expect(values(pose(1.5 * Math.PI))).toEqual(values(pose(1.9 * Math.PI)))
  })
})

describe('mixPoses', () => {
  const disco = DANCE_STYLES.disco.pose(1)
  const waltz = DANCE_STYLES.waltz.pose(2)

  it('starts at the first pose and ends at the second', () => {
    const rounded = (pose: Pose) => values(pose).map((v) => Math.abs(v) < 1e-9 ? '0' : v.toFixed(9))
    expect(rounded(mixPoses(disco, waltz, 0))).toEqual(rounded(disco))
    expect(rounded(mixPoses(disco, waltz, 1))).toEqual(rounded(waltz))
  })

  it('scales the whole pose, so a swing of 0 stands still', () => {
    expect(values(mixPoses(disco, disco, 0, 0)).every((v) => Math.abs(v) === 0)).toBe(true)
  })
})
