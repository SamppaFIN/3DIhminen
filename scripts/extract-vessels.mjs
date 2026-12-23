// Builds public/models/vessels.glb (the heart and the vessels of the trunk, head and neck) from the glTF
// that scripts/export-vessels.py exports from Z-Anatomy. The limb vessels come from the Open3D limb
// models, so the vessels those models already have, and the rest of the limb vessels, are left out.
// Z-Anatomy models both sides and the vessels of the trunk are not symmetric (the aortic arch, the
// azygos vein), so the app does not mirror this model.
// Usage: node scripts/extract-vessels.mjs <path/to/vessels-src.glb>
// (reads <path>.json, written by the export, and the limb, trunk and upper-limb models)
// Source and licence: public/models/ATTRIBUTION.md

import { readFileSync } from 'node:fs'
import { applyFlatMaterials, readSource, simplifyLayerParts, writeCompressed } from './model-utils.mjs'
import { fitToOpen3D, regroup } from './z-anatomy.mjs'

const OUTPUT = 'public/models/vessels.glb'
// Below the groin (y in metres) or entirely outside the shoulders (|x|), a vessel belongs to a limb.
const GROIN_Y = 0.88
const SHOULDER_X = 0.1
// Vessels the upper-limb model has under other names. Its "Subclavian vein.r" holds the subclavian
// and brachiocephalic veins of both sides; its subclavian artery is mirrored. (Its common carotid
// artery is only the stump at the base, so Z-Anatomy's whole common carotid arteries are kept.)
const IN_UPPER_LIMB = new Set([
  'right subclavian artery',
  'left subclavian artery',
  'right subclavian vein',
  'left subclavian vein',
  'right brachiocephalic vein',
  'left brachiocephalic vein',
  'thoraco-acromial artery',
  'pectoral branches of thoraco-acromial artery',
  '(deep branch of transverse cervical artery)',
  '(superficial branch of transverse cervical artery)',
])

const input = process.argv[2]
if (!input) throw new Error('Usage: node scripts/extract-vessels.mjs <path/to/vessels-src.glb>')
const exported = JSON.parse(readFileSync(`${input}.json`, 'utf8'))
const fit = await fitToOpen3D(exported.reference)

const baseName = (name) => name.replace(/\.[rl]$/, '').toLowerCase()
const inLimbModels = new Set(IN_UPPER_LIMB)
for (const model of ['lower-limb', 'upper-limb']) {
  const { doc } = await readSource(`public/models/${model}.glb`)
  const group = doc.getRoot().listScenes()[0].listChildren().find((g) => g.getName() === 'Vessels')
  for (const node of group.listChildren()) inLimbModels.add(baseName(node.getName()))
}
const inLimb = ([min, max]) => max[1] < GROIN_Y || min[0] >= SHOULDER_X || max[0] <= -SHOULDER_X
const kept = Object.entries(exported.vessels)
  .filter(([name, bounds]) => !inLimbModels.has(baseName(name)) && !inLimb(bounds))
  .map(([name]) => name)

const { io, doc } = await readSource(input)
regroup(doc, { Vessels: new Set(kept) }, fit)
applyFlatMaterials(doc, /$^/)
await simplifyLayerParts(doc)
await writeCompressed(io, doc, OUTPUT)
