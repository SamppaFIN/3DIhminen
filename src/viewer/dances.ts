// The skeleton dance styles (S13.2). A style gives the pose at beat phase `p` (radians; one beat
// is π). Limb angles are for the right side; Skeleton.tsx mirrors them to the left. All angles
// are 0 when standing still, so scaling a pose by the swing grows the dance from a standstill.

export type DanceStyle = 'classic' | 'disco' | 'robot' | 'waltz'
export type Angles = [x: number, y: number, z: number]
export type LimbPose = {
  thigh: Angles
  shin: Angles
  foot: Angles
  upperArm: Angles
  forearm: Angles
  hand: Angles
}
export type Pose = {
  // Pelvis rise above its resting height, metres.
  lift: number
  pelvis: Angles
  torso: Angles
  head: Angles
  jaw: number
  right: LimbPose
  left: LimbPose
}

type Style = { label: string; tempo: number; pose: (p: number) => Pose }

const lift = (x: number) => Math.max(0, x)
export const ease = (x: number) => x * x * (3 - 2 * x)

// Holds one value per beat and snaps to the next at the start of the beat: robotic ticks.
function ticks(p: number, values: number[], snap = 0.2): number {
  const beat = p / Math.PI
  const n = Math.floor(beat)
  const at = (i: number) => values[((i % values.length) + values.length) % values.length]
  const t = ease(Math.min(1, (beat - n) / snap))
  return at(n - 1) + (at(n) - at(n - 1)) * t
}

// The first dance (S13.1): kicks and waving arms, as in a 1929 cartoon.
function classic(p: number): Pose {
  const limb = (kickOffset: number, waveOffset: number): LimbPose => {
    const kick = lift(Math.sin(p + kickOffset))
    const wave = Math.sin(p + waveOffset)
    return {
      thigh: [-0.9 * kick, 0, -0.08 * kick],
      shin: [1.3 * kick, 0, 0],
      foot: [-0.3 * kick, 0, 0],
      upperArm: [-0.3, 0, -(1.6 + 0.35 * wave)],
      forearm: [-(0.9 + 0.5 * wave), 0, 0],
      hand: [0, 0, -0.4 * Math.sin(2 * p)],
    }
  }
  return {
    lift: 0.035 * Math.abs(Math.sin(p)),
    pelvis: [0, 0.25 * Math.sin(p / 2), 0.06 * Math.sin(p)],
    torso: [0.05 * Math.sin(2 * p), -0.15 * Math.sin(p / 2), -0.1 * Math.sin(p)],
    head: [0.2 * Math.sin(2 * p), 0.3 * Math.sin(p / 2), 0.15 * Math.sin(p + 1)],
    jaw: 0.12 + 0.12 * Math.sin(4 * p),
    right: limb(0, Math.PI),
    left: limb(Math.PI, 0),
  }
}

// Disco: the right arm points up and across, then down across the body; the left hand rests on
// the hip; the hips sway and the knees bend in turn.
function disco(p: number): Pose {
  const up = (1 + Math.sin(p / 2)) / 2
  const knee = (side: number) => lift(side * Math.sin(p))
  const leg = (side: number, out: number): Pick<LimbPose, 'thigh' | 'shin' | 'foot'> => ({
    thigh: [-0.25 * knee(side), 0, -out],
    shin: [0.5 * knee(side), 0, 0],
    foot: [-0.15 * knee(side), 0, 0],
  })
  return {
    lift: 0.02 * Math.abs(Math.sin(p)),
    pelvis: [0, 0.15 * Math.sin(p / 2), 0.1 * Math.sin(p)],
    torso: [0, -0.1 * Math.sin(p / 2), -0.12 * Math.sin(p)],
    head: [0.15 * lift(Math.sin(2 * p)), 0.25 * Math.sin(p / 2), 0],
    jaw: 0.08 + 0.04 * Math.sin(2 * p),
    right: {
      ...leg(1, 0.15 * up),
      upperArm: [-0.2 * up - 0.7 * (1 - up), 0, -2.5 * up + 0.2 * (1 - up)],
      forearm: [-0.1 * up - 0.4 * (1 - up), 0, 0],
      hand: [0, 0, 0],
    },
    left: {
      ...leg(-1, 0),
      upperArm: [0.2, 0, -0.5],
      forearm: [-1.6, 0, 0],
      hand: [0, 0, 0.3],
    },
  }
}

// Robot: elbows at right angles, and every move snaps into place on the beat and holds.
function robot(p: number): Pose {
  const arm = (raise: number[], elbow: number[]): Pick<LimbPose, 'upperArm' | 'forearm' | 'hand'> => ({
    upperArm: [ticks(p, raise), 0, -0.25],
    forearm: [ticks(p, elbow), 0, 0],
    hand: [0, 0, 0],
  })
  const leg = (bend: number[]): Pick<LimbPose, 'thigh' | 'shin' | 'foot'> => ({
    thigh: [-ticks(p, bend), 0, 0],
    shin: [2 * ticks(p, bend), 0, 0],
    foot: [-ticks(p, bend), 0, 0],
  })
  return {
    lift: -ticks(p, [0, 0.02, 0, 0.02]),
    pelvis: [0, 0, 0],
    torso: [0, ticks(p, [0, 0.3, 0, -0.3]), 0],
    head: [ticks(p, [0, 0, 0.2, 0]), ticks(p, [0, 0.6, 0, -0.6]), 0],
    jaw: ticks(p, [0, 0.15, 0, 0.15]),
    right: { ...leg([0, 0.15, 0, 0]), ...arm([0, -0.8, 0, 0], [-1.57, -1.57, -0.4, -1.57]) },
    left: { ...leg([0, 0, 0, 0.15]), ...arm([0, 0, 0, -0.8], [-1.57, -0.4, -1.57, -1.57]) },
  }
}

// Waltz in three-four time: the arms hold an invisible partner, the body rises and falls over
// each bar, and the couple turns one way and back.
function waltz(p: number): Pose {
  const bar = (2 * p) / 3
  const glide = Math.sin(p / 3)
  const leg = (side: number): Pick<LimbPose, 'thigh' | 'shin' | 'foot'> => ({
    thigh: [-0.3 * side * glide, 0, 0],
    shin: [0.25 * lift(Math.sin(bar)), 0, 0],
    foot: [-0.1, 0, 0],
  })
  return {
    lift: 0.02 * (1 - Math.cos(bar)),
    pelvis: [0, 0.8 * glide, 0],
    torso: [-0.05, 0, 0.08 * glide],
    head: [-0.1, 0.35 + 0.1 * glide, 0],
    jaw: 0.03,
    // Right hand on the partner's back, left hand holding theirs out to the side.
    right: { ...leg(1), upperArm: [-0.4, 0, -0.3], forearm: [-1.3, 0, 0], hand: [0, 0, 0] },
    left: { ...leg(-1), upperArm: [-0.3, 0, -1.3], forearm: [-0.6, 0, 0], hand: [0, 0, 0] },
  }
}

export const DANCE_STYLES: Record<DanceStyle, Style> = {
  classic: { label: 'Piirroselokuva', tempo: 2.2, pose: classic },
  disco: { label: 'Disco', tempo: 2, pose: disco },
  robot: { label: 'Robotti', tempo: 1.8, pose: robot },
  waltz: { label: 'Valssi', tempo: 1.5, pose: waltz },
}

function mixAngles(a: Angles, b: Angles, w: number, scale: number): Angles {
  return [0, 1, 2].map((i) => (a[i] + (b[i] - a[i]) * w) * scale) as Angles
}

function mixLimb(a: LimbPose, b: LimbPose, w: number, scale: number): LimbPose {
  const limb = {} as LimbPose
  for (const key of Object.keys(a) as (keyof LimbPose)[]) limb[key] = mixAngles(a[key], b[key], w, scale)
  return limb
}

// `a` blended towards `b` by w (0 to 1), then scaled.
export function mixPoses(a: Pose, b: Pose, w: number, scale = 1): Pose {
  const mix = (x: number, y: number) => (x + (y - x) * w) * scale
  return {
    lift: mix(a.lift, b.lift),
    pelvis: mixAngles(a.pelvis, b.pelvis, w, scale),
    torso: mixAngles(a.torso, b.torso, w, scale),
    head: mixAngles(a.head, b.head, w, scale),
    jaw: mix(a.jaw, b.jaw),
    right: mixLimb(a.right, b.right, w, scale),
    left: mixLimb(a.left, b.left, w, scale),
  }
}
