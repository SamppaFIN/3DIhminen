// Builds public/models/nerves-ligaments.glb (the nerves and ligaments of the trunk, head and neck)
// from the glTF that scripts/export-nerves-ligaments.py exports from Z-Anatomy. Z-Anatomy models
// both sides, so the app does not mirror this model, like vessels.glb.
// Usage: node scripts/extract-nerves-ligaments.mjs <path/to/nerves-ligaments-src.glb>
// (reads <path>.json, written by the export, and the trunk and upper-limb models for the alignment)
// Source and licence: public/models/ATTRIBUTION.md

import { readFileSync } from 'node:fs'
import { applyFlatMaterials, readSource, simplifyLayerParts, writeCompressed } from './model-utils.mjs'
import { fitToOpen3D, regroup } from './z-anatomy.mjs'

const OUTPUT = 'public/models/nerves-ligaments.glb'
// Parts the lower-limb model already has, under its own names ("Ilioinguinal nerve.r",
// "Iliohypogastric nerve, anterior branch.r", "Intercornual ligament.r").
const IN_LOWER_LIMB = new Set([
  'Iliohypogastric nerve.r',
  'Iliohypogastric nerve.l',
  'Ilio-inguinal nerve.r',
  'Ilio-inguinal nerve.l',
  'Intercornual ligament.r',
  'Intercornual ligament.l',
])

const input = process.argv[2]
if (!input) throw new Error('Usage: node scripts/extract-nerves-ligaments.mjs <path/to/nerves-ligaments-src.glb>')
const exported = JSON.parse(readFileSync(`${input}.json`, 'utf8'))
const fit = await fitToOpen3D(exported.reference)

const groups = { Nerves: new Set(), Ligaments: new Set() }
for (const [name, { group }] of Object.entries(exported.parts)) if (!IN_LOWER_LIMB.has(name)) groups[group].add(name)

const { io, doc } = await readSource(input)
regroup(doc, groups, fit)
applyFlatMaterials(doc, /$^/)
await simplifyLayerParts(doc)
await writeCompressed(io, doc, OUTPUT)
