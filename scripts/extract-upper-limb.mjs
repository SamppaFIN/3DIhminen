// Builds public/models/upper-limb.glb (arm and hand, with their vessels) from the Open3DModel upper limb GLB.
// Usage: node scripts/extract-upper-limb.mjs <path/to/upper-limb.glb>
// Source and licence: public/models/ATTRIBUTION.md

import { readFileSync } from 'node:fs'
import { applyFlatMaterials, readSource, simplifyLayerParts, writeCompressed } from './model-utils.mjs'

const OUTPUT = 'public/models/upper-limb.glb'

// The source groups nodes by region and type ("Arm - muscles", "Forearm - bones", ...).
// The limb's muscle and bone groups are merged into "Muscles" and "Bones", the names the app uses.
// The fascia sheets, septa, membranes, retinacula and fibrous sheaths of the "capsules, ligaments,
// fasciae" groups go into "Fascia" (the tendon-and-fascia layer); the capsules, ligaments and discs
// of those groups, and the bursae and tendon sheaths of the "synovia, bursae" groups, into "Ligaments"
// (the ligament layer). The nerves of all regions, from the brachial plexus on, go into "Nerves".
// The arteries and veins of all regions go into "Vessels" (the vessel layer), except the
// brachiocephalic trunk, which only the right side has: the app mirrors the right side to the left.
// The trunk's bones are left out: the lower-limb model already has the lumbar spine and sacrum,
// and the rest of the trunk comes with phase C.
const REGIONS = ['Pectoral girdle', 'Arm', 'Forearm', 'Hand and wrist']
const MUSCLE_GROUPS = new Set(REGIONS.map((r) => `${r} - muscles`))
const BONE_GROUPS = new Set(REGIONS.map((r) => `${r} - bones`))
const FASCIA_GROUPS = new Set(REGIONS.map((r) => `${r} - capsules, ligaments, fasciae`))
const VESSEL_GROUP = / - (arteries|veins)$/
const NERVE_GROUP = / - nerves$/
const SYNOVIAL_GROUPS = new Set(REGIONS.map((r) => `${r} - synovia, bursae`))
const NOT_MIRRORED = new Set(['Brachiocephalic artery.r'])
const FASCIA_NAME = /fascia|intermuscular septum|interosseous membrane|retinaculum|intertendinous|fibrous sheath/i
// Overlay copies of muscle parts (about 1 mm off the parent muscle) and synovial sheaths.
const SKIP_MATERIALS = new Set(['Overlays.001', 'sheathmat'])
// Structures from other groups (e.g. the flexor retinaculum) that the data refers to; they stay in Muscles.
const structures = JSON.parse(readFileSync('src/data/structures.json', 'utf8'))
const EXTRA = new Set(structures.flatMap((s) => s.meshes))

// Tendons, aponeuroses, extensor hoods, ligaments and retinacula get the tendon material.
const TENDON_NAME = /tendon|aponeurosis|ligament|lig\.|hood|retinacul/i

const input = process.argv[2]
if (!input) throw new Error('Usage: node scripts/extract-upper-limb.mjs <path/to/upper-limb.glb>')

const { io, doc } = await readSource(input)
const scene = doc.getRoot().listScenes()[0]
const sourceGroups = scene.listChildren()
const muscles = doc.createNode('Muscles')
const bones = doc.createNode('Bones')
const fascia = doc.createNode('Fascia')
const vessels = doc.createNode('Vessels')
const nerves = doc.createNode('Nerves')
const ligaments = doc.createNode('Ligaments')
scene.addChild(muscles).addChild(bones).addChild(fascia).addChild(vessels).addChild(nerves).addChild(ligaments)

const skipped = (node) =>
  node.getMesh()?.listPrimitives().some((p) => SKIP_MATERIALS.has(p.getMaterial()?.getName() ?? '')) ?? false

for (const group of sourceGroups) {
  const name = group.getName()
  for (const node of group.listChildren()) {
    // Fascia first: structures.json also describes the fascia, which must stay in its own group.
    const target =
      FASCIA_GROUPS.has(name) && FASCIA_NAME.test(node.getName()) && !skipped(node)
        ? fascia
        : EXTRA.has(node.getName())
          ? muscles
          : MUSCLE_GROUPS.has(name) && !skipped(node)
            ? muscles
            : BONE_GROUPS.has(name)
              ? bones
              : VESSEL_GROUP.test(name) && !NOT_MIRRORED.has(node.getName()) && !skipped(node)
                ? vessels
                : NERVE_GROUP.test(name)
                  ? nerves
                  : FASCIA_GROUPS.has(name) || SYNOVIAL_GROUPS.has(name)
                    ? ligaments
                    : null
    group.removeChild(node)
    if (target) target.addChild(node)
    else node.dispose()
  }
  group.dispose()
}
// structures.json covers every model, so not all of its meshes are in this source;
// the data tests check that each one exists in some model.

applyFlatMaterials(doc, TENDON_NAME)
await simplifyLayerParts(doc)
await writeCompressed(io, doc, OUTPUT)
