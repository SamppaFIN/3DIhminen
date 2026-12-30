import { AREAS } from './areas'
import type { BodyArea } from './viewer/body'
import type { Side } from './viewer/mirror'
import { REGION_NAMES, type Region } from './viewer/regions'

// Finds the part of the body a person means from what they write, e.g. "vasemman polven takana
// sattuu". Finnish inflects its words, so places are matched by stems. This only moves the camera:
// the pain point itself is still picked on the model.

export type Place = {
  area: BodyArea
  // A more exact place inside the area; the camera looks at it from the right direction.
  region?: Region
  side?: Side
  label: string
}

type View = readonly [number, number, number]
// Directions on the right side (model frame, +Z front, -X outer side); mirrored for the left.
const FRONT: View = [-0.35, 0.15, 1]
const BACK: View = [-0.25, 0.15, -1]
const OUTER: View = [-1, 0.12, 0.25]
// From the front, over the other leg or the trunk, which would hide a view straight from the inside.
const INNER: View = [0.6, 0.12, 1]
const BELOW: View = [-0.25, -0.8, -0.45]
const ABOVE: View = [-0.3, 0.75, 0.8]

// Each line is one way to say it: stems that must all begin some word. The longest match wins, so
// "polven takana" is the hollow of the knee and "polvi" the knee.
type Entry = { area: BodyArea; region?: Region; view?: View; stems: string[] }
const ENTRIES: Entry[] = [
  { area: 'head', stems: ['pää'] },
  { area: 'head', region: 'head_back', view: BACK, stems: ['takaraiv', 'pää taka'] },
  { area: 'head', region: 'temple', view: OUTER, stems: ['ohimo'] },
  { area: 'head', region: 'face', view: FRONT, stems: ['kasvo', 'poski', 'poske', 'otsa'] },
  { area: 'head', region: 'jaw', view: OUTER, stems: ['leuka', 'leua', 'leuko'] },
  { area: 'neck', region: 'neck', view: BACK, stems: ['niska', 'kaula taka'] },
  { area: 'neck', region: 'neck_front', view: FRONT, stems: ['kaula', 'kaula etu'] },
  { area: 'neck', region: 'neck_side', view: OUTER, stems: ['kaula sivu'] },
  { area: 'trunk', region: 'chest', view: FRONT, stems: ['rinta', 'rinna', 'kylki', 'kylje'] },
  { area: 'abdomen', region: 'abdomen', view: FRONT, stems: ['vatsa', 'maha'] },
  { area: 'back', stems: ['selkä', 'selä'] },
  { area: 'back', region: 'upper_back', view: BACK, stems: ['yläsel', 'lapa', 'lapo', 'hartia', 'hartio', 'selkä ylä', 'selä ylä'] },
  { area: 'back', region: 'lower_back', view: BACK, stems: ['alasel', 'ristisel', 'selkä ala', 'selä ala'] },
  { area: 'shoulder', region: 'shoulder', stems: ['olkap', 'olka'] },
  { area: 'upper_arm', stems: ['olkav', 'käsiv'] },
  { area: 'upper_arm', region: 'upper_arm_front', view: FRONT, stems: ['olkav etu', 'hauis', 'hauik'] },
  { area: 'upper_arm', region: 'upper_arm_back', view: BACK, stems: ['olkav taka', 'ojentaja'] },
  { area: 'upper_arm', region: 'upper_arm_lateral', view: OUTER, stems: ['olkav ulko'] },
  { area: 'upper_arm', region: 'upper_arm_medial', view: INNER, stems: ['olkav sisä'] },
  { area: 'elbow', region: 'elbow_back', view: BACK, stems: ['kyynärp'] },
  { area: 'elbow', region: 'elbow_front', view: FRONT, stems: ['kyynärtai', 'kyynärp etu'] },
  { area: 'elbow', region: 'elbow_lateral', view: OUTER, stems: ['kyynärp ulko'] },
  { area: 'elbow', region: 'elbow_medial', view: INNER, stems: ['kyynärp sisä'] },
  { area: 'forearm', stems: ['kyynärv'] },
  { area: 'forearm', region: 'forearm_front', view: FRONT, stems: ['kyynärv etu'] },
  { area: 'forearm', region: 'forearm_back', view: BACK, stems: ['kyynärv taka'] },
  { area: 'forearm', region: 'forearm_lateral', view: OUTER, stems: ['kyynärv peukal', 'kyynärv ulko'] },
  { area: 'forearm', region: 'forearm_medial', view: INNER, stems: ['kyynärv pikku', 'kyynärv sisä'] },
  { area: 'wrist', region: 'wrist', stems: ['ranne', 'rante'] },
  { area: 'hand', stems: ['käsi', 'käde', 'käte'] },
  { area: 'hand', region: 'palm', view: FRONT, stems: ['kämmen'] },
  { area: 'hand', region: 'hand_back', view: BACK, stems: ['kämmensel'] },
  { area: 'hand', region: 'thumb', stems: ['peukal'] },
  { area: 'hand', region: 'fingers', stems: ['sorm', 'etusorm', 'keskisorm', 'pikkusorm', 'nimettöm'] },
  { area: 'pelvis', stems: ['lantio'] },
  { area: 'pelvis', region: 'hip', view: OUTER, stems: ['lonkka', 'lonka'] },
  { area: 'pelvis', region: 'groin', view: FRONT, stems: ['nivus', 'nivun', 'nivuks'] },
  { area: 'pelvis', region: 'buttock', view: BACK, stems: ['pakar', 'peppu', 'pepu'] },
  { area: 'thigh', stems: ['reisi', 'reide', 'reite'] },
  { area: 'thigh', region: 'thigh_front', view: FRONT, stems: ['reide etu', 'reisi etu', 'etureisi', 'etureide', 'etureite'] },
  { area: 'thigh', region: 'thigh_back', view: BACK, stems: ['reide taka', 'reisi taka', 'takareisi', 'takareide', 'takareite'] },
  { area: 'thigh', region: 'thigh_lateral', view: OUTER, stems: ['reide ulko', 'reisi ulko'] },
  { area: 'thigh', region: 'thigh_medial', view: INNER, stems: ['reide sisä', 'reisi sisä', 'sisäreisi', 'sisäreide', 'sisäreite'] },
  { area: 'knee', region: 'knee', view: FRONT, stems: ['polv'] },
  { area: 'knee', region: 'popliteal', view: BACK, stems: ['polvitai', 'polv taka'] },
  { area: 'leg', stems: ['jalka', 'jala', 'jalo'] },
  { area: 'leg', region: 'shin', view: FRONT, stems: ['sääri', 'sääre', 'sääre etu'] },
  { area: 'leg', region: 'calf', view: BACK, stems: ['pohje', 'pohke', 'sääre taka'] },
  { area: 'leg', region: 'leg_lateral', view: OUTER, stems: ['sääre ulko'] },
  { area: 'leg', region: 'leg_medial', view: INNER, stems: ['sääre sisä'] },
  { area: 'foot', stems: ['jalkater'] },
  { area: 'foot', region: 'achilles', view: BACK, stems: ['akilles', 'kantajän'] },
  { area: 'foot', region: 'ankle', view: OUTER, stems: ['nilkka', 'nilka', 'nilko'] },
  { area: 'foot', region: 'heel', view: BACK, stems: ['kantap', 'kanta'] },
  { area: 'foot', region: 'sole', view: BELOW, stems: ['jalkapohj', 'jalanpohj'] },
  { area: 'foot', region: 'dorsum', view: ABOVE, stems: ['jalkapöy'] },
  { area: 'foot', region: 'toes', view: ABOVE, stems: ['varvas', 'varpa', 'isovar', 'ukkovar', 'pikkuvar'] },
  { area: 'foot', region: 'foot_lateral', view: OUTER, stems: ['jalkater ulko'] },
  { area: 'foot', region: 'foot_medial', view: INNER, stems: ['jalkater sisä'] },
]

// Areas on the midline have no side.
const MIDLINE = new Set<BodyArea>(['head', 'neck', 'trunk', 'back', 'abdomen'])
export const hasSide = (area: BodyArea) => !MIDLINE.has(area)

const MIN_PARTIAL = 2

export function words(text: string): string[] {
  return text.toLocaleLowerCase('fi').split(/[^\p{L}\d]+/u).filter(Boolean)
}

export function sideIn(query: string): Side | undefined {
  for (const word of words(query)) {
    if (word.startsWith('vase')) return 'left'
    if (word.startsWith('oikea')) return 'right'
  }
  return undefined
}

// How well the words match one way to say a place: 0 for no match. A stem that begins a word counts
// fully; the word still being written (the last one) may also be the beginning of a stem.
function score(tokens: string[], phrase: string): number {
  let total = 0
  for (const stem of phrase.split(' ')) {
    if (tokens.some((t) => t.startsWith(stem))) total += stem.length * 10
    else {
      const last = tokens.at(-1)!
      if (last.length < MIN_PARTIAL || !stem.startsWith(last)) return 0
      total += last.length
    }
  }
  return total
}

export function placeLabel(place: Pick<Place, 'area' | 'region' | 'side'>): string {
  const name = place.region ? REGION_NAMES[place.region] : AREAS.find((a) => a.id === place.area)!.label
  if (!place.side || !hasSide(place.area)) return name
  return `${name}, ${place.side === 'left' ? 'vasen' : 'oikea'}`
}

// Best match first.
export function findPlaces(query: string, limit = 3): Place[] {
  const tokens = words(query).filter((w) => !w.startsWith('vase') && !w.startsWith('oikea'))
  if (tokens.length === 0) return []
  const side = sideIn(query)
  return ENTRIES.map((entry) => ({ entry, score: Math.max(...entry.stems.map((phrase) => score(tokens, phrase))) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry: { area, region } }) => {
      const place = { area, region, side: hasSide(area) ? side : undefined }
      return { ...place, label: placeLabel(place) }
    })
}

export const viewOf = (region: Region | undefined): View | undefined => ENTRIES.find((e) => region && e.region === region)?.view
