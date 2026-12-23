// Shared steps of the extract-*.mjs scripts: read an Open3D GLB, give it flat materials,
// and write it meshopt-compressed.

import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

export async function readSource(path) {
  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  })
  return { io, doc: await io.read(path) }
}

// Fascia sheets that wrap a whole limb, the back, the neck or a muscle of the head: see-through, so
// the muscles under them stay visible when both the muscles and the tendon-and-fascia layer are shown.
const ENVELOPING_FASCIA =
  /^(Fascia lata|Crural fascia|Brachial fascia|Antebrachial fascia|Gluteal aponeurosis|Clavipectoral fascia|Thoracolumbar fascia|Superficial investing cervical fascia|Superficial layer of temporal fascia|Masseteric fascia)/
const FASCIA_ALPHA = 0.5
const VEIN_NAME = /vein|venous|sinus/i
// Fluid-filled sacs and sheaths: see-through, like the enveloping fascia.
const SYNOVIAL_NAME = /bursa|sheath|vagina|recess/i

// The source textures are CC BY-NC-SA, so all textures are dropped and replaced with flat materials.
// Colours are linear RGB of the design-brief tokens --muscle and --tendon; bone is a neutral ivory.
// Nodes in the "Bones" group get the bone material; nodes in the "Vessels" group the vein material if
// their names say so, else the artery material; nodes in the "Nerves" group the nerve material; nodes in
// the "Ligaments" group the see-through bursa material for bursae and tendon sheaths, else the ligament
// material; nodes in the "Fascia" group the tendon material,
// or the see-through fascia material if they envelop muscles; nodes whose names match tendonName
// the tendon material; and everything else the muscle material. The app's layers
// (src/viewer/layers.ts) tell tendons and fascia apart from muscles by these material names.
export function applyFlatMaterials(doc, tendonName) {
  const root = doc.getRoot()
  const flat = (name, rgb, alpha = 1) =>
    doc.createMaterial(name).setBaseColorFactor([...rgb, alpha]).setMetallicFactor(0).setRoughnessFactor(0.7)
  const tendonColor = [0.7969, 0.6698, 0.4489]
  const materials = {
    muscle: flat('muscle', [0.5215, 0.0859, 0.0877]),
    tendon: flat('tendon', tendonColor),
    fascia: flat('fascia', tendonColor, FASCIA_ALPHA).setAlphaMode('BLEND'),
    bone: flat('bone', [0.8281, 0.7747, 0.6721]),
    // Brighter than the muscle red, and blue: sRGB #d01818 and #3355c0.
    artery: flat('artery', [0.6308, 0.0091, 0.0091]),
    vein: flat('vein', [0.0331, 0.0908, 0.5271]),
    // Yellow, grey-blue and see-through light blue: sRGB #e8c030, #9aaabb and #8cc4e6.
    nerve: flat('nerve', [0.807, 0.5271, 0.0296]),
    ligament: flat('ligament', [0.3231, 0.402, 0.4969]),
    bursa: flat('bursa', [0.2623, 0.552, 0.7913], FASCIA_ALPHA).setAlphaMode('BLEND'),
  }
  const materialOf = (group, node) => {
    if (group === 'Bones') return materials.bone
    if (group === 'Vessels') return VEIN_NAME.test(node) ? materials.vein : materials.artery
    if (group === 'Nerves') return materials.nerve
    if (group === 'Ligaments') return SYNOVIAL_NAME.test(node) ? materials.bursa : materials.ligament
    if (group === 'Fascia') return ENVELOPING_FASCIA.test(node) ? materials.fascia : materials.tendon
    return tendonName.test(node) ? materials.tendon : materials.muscle
  }
  for (const group of root.listScenes()[0].listChildren()) {
    for (const node of group.listChildren()) {
      const material = materialOf(group.getName(), node.getName())
      for (const primitive of node.getMesh()?.listPrimitives() ?? []) primitive.setMaterial(material)
    }
  }
  for (const texture of root.listTextures()) texture.dispose()
  for (const material of root.listMaterials()) {
    if (!Object.values(materials).includes(material)) material.dispose()
  }
  for (const extension of root.listExtensionsUsed()) extension.dispose()
}

// The vessels, nerves and ligaments would more than double the size of a limb model. The error is
// relative to each mesh's size. A vein network is large but thin: above about 0.05 % its thin branches
// break into fragments. Ligaments, capsules and bursae are compact and take a coarser error.
const LAYER_ERRORS = { Vessels: 0.0005, Nerves: 0.0005, Ligaments: 0.005 }

export async function simplifyLayerParts(doc) {
  await MeshoptSimplifier.ready
  for (const group of doc.getRoot().listScenes()[0].listChildren()) {
    const error = LAYER_ERRORS[group.getName()]
    if (!error) continue
    for (const node of group.listChildren()) {
      for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
        weldPrimitive(primitive)
        simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: 0, error })
      }
    }
  }
}

export async function writeCompressed(io, doc, output) {
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(output, doc)
  const groups = doc.getRoot().listScenes()[0].listChildren()
  console.log(`Wrote ${output}: ${groups.map((g) => `${g.getName()} ${g.listChildren().length}`).join(', ')}`)
}
