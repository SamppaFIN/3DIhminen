# Attribution

This folder holds six adapted models, all licensed CC BY-SA 4.0 (see `LICENSE.md`).

## lower-limb.glb

### Source

"Open3DModel - Lower limb - English labels" by Open3D project, Jan Kooloos, RadboudUMC, Eungyeol Lee, LUMC et al, license: CC BY-SA 4.0

- Model page: https://anatomytool.org/node/63936 (version July 2025)
- Downloaded file: https://caskanatomy.info/open3dmodelfiles/lower-limb/lower-limb-glb.zip
  - Last-Modified: 2026-10-20, downloaded 2026-12-23
  - SHA-256 (zip): `d989a6f076054ada639f597a0d21764e7e7b165a008f73493b5c803af826d7f0`
  - SHA-256 (lower-limb.glb inside the zip): `5ecb1ef4c07a2f6aa17021ee6f6d0bb0587595821467ec8c6a14f24ee1091173`

The Open3D model is based on Z-Anatomy ("Z-Anatomy – The libre 3D atlas of anatomy", CC BY-SA 4.0), which is based on BodyParts3D (© The Database Center for Life Science, CC BY-SA 2.1 JP at the time of derivation; now CC BY 4.0).

### Changes made

`lower-limb.glb` was produced with `scripts/extract-lower-limb.mjs`:

1. Kept the muscles, tendons and bones of the right lower limb, and, in a Fascia group of their own, the fasciae, intermuscular septa and retinacula of the source's Fascia group (e.g. the fascia lata and the iliotibial tract). Merged the source's Arteries and Veins groups into a Vessels group, kept the Nerves group (without the spinal cord and the arachnoid mater), and merged the Ligaments and Bursae groups (ligaments, joint capsules, menisci, bursae and tendon sheaths) into a Ligaments group. The cartilage and the overlays were removed.
2. Removed all textures and replaced the materials with nine flat materials (muscle, tendon, bone, artery, vein, nerve, ligament, and see-through materials for the fascia sheets that wrap the limb and for the bursae and tendon sheaths). The source textures are based on "Thoracic walls" by Claudia Krebs et al., UBC, licensed CC BY-NC-SA 4.0, so they are not included.
3. Simplified the vessels and nerves with meshoptimizer (error 0.05 % of each mesh's size) and the ligaments, capsules and bursae with an error of 0.5 %.
4. Re-encoded the geometry with meshopt compression instead of Draco.

Node names are unchanged from the source.

## upper-limb.glb

### Source

"Open3DModel - Upper limb - English labels" by Open3D project, Jan Kooloos, RadboudUMC, Eungyeol Lee, LUMC et al, license: CC BY-SA 4.0

- Model page: https://anatomytool.org/content/open3dmodel-upper-limb-english-labels (version July 2025)
- Downloaded file: https://caskanatomy.info/open3dmodelfiles/upper-limb/upper-limb-glb.zip
  - Last-Modified: 2026-10-14, downloaded 2026-10-20
  - SHA-256 (zip): `6e42dce574f044fc7f2c4a608be213f6349d538d31d190db343f314ec7ca5368`
  - SHA-256 (upper-limb.glb inside the zip): `9a8b824935a399aef750c7b78bacdccfb54ae7104c3065147de0f37f69d82dfe`

Like the lower limb, the Open3D model is based on Z-Anatomy and BodyParts3D.

### Changes made

`upper-limb.glb` was produced with `scripts/extract-upper-limb.mjs`:

1. Kept the muscles, tendons and bones of the right pectoral girdle, arm, forearm and hand, the connective-tissue structures listed in `src/data/structures.json`, and, in a Fascia group of their own, the fasciae, intermuscular septa, interosseous membrane, extensor retinaculum, fibrous sheaths and the intertendinous connections of the extensor digitorum from the source's capsule, ligament and fascia groups, the arteries and veins of all regions except the brachiocephalic trunk (the app mirrors the right side to the left, and the left side has no brachiocephalic trunk), the nerves of all regions (from the roots of the brachial plexus on), and the capsules, ligaments, discs, bursae and tendon sheaths of the limb's regions. Cartilage, the bones of the back, and the overlay copies of muscle parts were removed.
2. Merged the source's region groups ("Arm - muscles", "Forearm - bones", "Hand and wrist - arteries", ...) into six groups, "Muscles", "Bones", "Fascia", "Vessels", "Nerves" and "Ligaments".
3. Removed all textures and replaced the materials with nine flat materials (muscle, tendon, bone, artery, vein, nerve, ligament, and see-through materials for the fascia sheets that wrap the limb and for the bursae and tendon sheaths).
4. Simplified the vessels and nerves with meshoptimizer (error 0.05 % of each mesh's size) and the ligaments, capsules and bursae with an error of 0.5 %.
5. Re-encoded the geometry with meshopt compression instead of Draco.

Node names are unchanged from the source.

## trunk.glb

### Source

"Open3DModel - Muscles of thorax, abdomen and back - English labels" by Open3D project, Eungyeol Lee, LUMC, Andreas Herrler, MUMC+ et al, license: CC BY-SA 4.0

- Model page: https://anatomytool.org/content/open3dmodel-muscles-thorax-abdomen-and-back-english-labels (version March 2026)
- Downloaded file: https://caskanatomy.info/open3dviewer/3dmodels/muscles-thorax-abdomen/muscles-thorax-abdomen.glb
  - Last-Modified: 2026-12-11, downloaded 2026-12-23
  - SHA-256: `5fdde23c0bcdf6bab85fef4a66179931ffaf77b125d9af95736aa918501d332d`

Like the limb models, the Open3D model is based on Z-Anatomy and BodyParts3D.

### Changes made

`trunk.glb` was produced with `scripts/extract-trunk.mjs`:

1. Kept the right-side muscles of the thorax, abdomen and back that are not already in the limb models, the linea alba, and, in a Fascia group of their own, the thoracolumbar, clavipectoral and iliopsoas fasciae, and the ribs, sternum, costal cartilage and the vertebrae C1–T11 (both sides, as in the source). The muscles of the shoulder girdle and the iliopsoas (already in the limb models), the overlay copies of muscle parts, the other bones, the articular structures, and the endothoracic and transversalis fasciae were removed.
2. Merged the source's groups into three groups, "Muscles", "Bones" and "Fascia".
3. Removed all textures and replaced the materials with four flat materials (muscle, tendon, bone, and a see-through fascia material for the sheets that wrap the back and the chest wall).
4. Simplified the geometry with meshoptimizer (error 0.1 % of each mesh's size) and re-encoded it with meshopt compression instead of Draco.

Node names are unchanged from the source.

## head-neck.glb

### Source

"Z-Anatomy - The libre 3D atlas of anatomy" by Gauthier Kervyn, Marcin Zielinski et al., license: CC BY-SA 4.0. Based on "BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan".

- Repository: https://github.com/Z-Anatomy/Models-of-human-anatomy (commit `ded1a55381328f3f242426f0e8e711c5fca62c14`, cloned 2026-10-05)
  - SHA-256 (Z-Anatomy.zip): `e029688545627bd0214b269e1063143abb580aad72b2c2445d6d8a9a0d9da736`
  - SHA-256 (Startup.blend inside the zip): `9f08a17ea0115fed80b2a73ecdf0a1bc2ab2f6956f37c593ce23d513ea35afcd`

The parts of Z-Anatomy adapted from models under non-commercial licences (the inner ear, the kidney) are not included.

### Changes made

`head-neck.glb` was produced in two steps: `scripts/export-head-neck.py` (Blender 4.5) exported the selected objects to glTF without materials, and `scripts/extract-head-neck.mjs` built the final file:

1. Kept the right-side masticatory, facial, epicranial, neck, suprahyoid, infrahyoid and suboccipital muscles, the bones of the skull, the mandible, the hyoid, the teeth and the thyroid and cricoid cartilages (both sides), and, in a Fascia group of their own, the right-side masseteric fascia, the superficial layer of the temporal fascia and the superficial investing cervical fascia. All other structures, including the laryngeal and pharyngeal muscles, were removed.
2. Merged the objects into three groups, "Muscles", "Bones" and "Fascia", and aligned them to the Open3D models above with a per-axis scale and offset fitted to the cervical vertebrae, T1 and the clavicle (scale 0.986–0.999, offset under 1 mm).
3. Replaced the materials with four flat materials (muscle, tendon, bone, and a see-through fascia material for the fascia sheets).
4. Simplified the geometry with meshoptimizer (error 0.1 % of each mesh's size) and encoded it with meshopt compression.

Object names are unchanged from the source.

## skin.glb

### Source

The same Z-Anatomy file as `head-neck.glb` above (same repository, commit and checksums).

### Changes made

`skin.glb`, the body surface of the whole-body figure, was produced in two steps: `scripts/export-skin.py` (Blender 4.5) exported the skin regions and the front of the eyeballs and irises to glTF without materials, and `scripts/extract-skin.mjs` built the final file:

1. Kept the skin regions of the head, neck, trunk and limbs (both sides) and the front of the eyes. The hair and the regions of the perineum were removed.
2. Stored in each region the body area and side it belongs to (glTF extras), merged the objects into two groups, "Skin" and "Eyes", and aligned them to the Open3D models as for `head-neck.glb`.
3. Removed the materials; the app gives the figure flat skin and eye colours.
4. Simplified the geometry with meshoptimizer (error 0.1 % of each mesh's size).
5. Kept only the outer face of each skin region (in the source each is a thin closed slab), joined the edges of neighbouring regions, by at most 1.5 mm, and averaged their normals there (`scripts/skin-surface.mjs`). Removed the texture coordinates.
6. Encoded the geometry with meshopt compression.

Step 5 was added on 2027-01-01 and run on the `skin.glb` published until then, not on a new export.

Object names are unchanged from the source.

## vessels.glb

### Source

The same Z-Anatomy file as `head-neck.glb` above (same repository, commit and checksums; downloaded again 2026-12-23 and checked against them).

### Changes made

`vessels.glb`, the heart and the blood vessels of the trunk, head and neck, was produced in two steps: `scripts/export-vessels.py` (Blender 4.5) exported the arterial and venous systems to glTF without materials, and `scripts/extract-vessels.mjs` built the final file:

1. Drew the vessels, which are curves in the source, with less detail (8 instead of 12 vertices around a vessel, 4 instead of 12 steps per curve segment) and turned them into meshes.
2. Kept both sides of the heart's chambers, the coronary vessels, the great vessels and the vessels of the trunk, neck and face. Removed the valves and papillary muscles, the vessels inside the skull, the orbit, the spinal canal, the lungs and the kidneys, and the limb vessels: those below the groin or outside the shoulders, and those the limb models above already have (by name, and the subclavian vessels, the brachiocephalic veins and the branches of the thoraco-acromial artery and the transverse cervical artery, which the upper-limb model has under other names).
3. Merged the objects into one "Vessels" group and aligned it to the Open3D models as for `head-neck.glb`.
4. Replaced the materials with two flat materials: blue for the veins and venous sinuses, red for the arteries and the heart.
5. Simplified the geometry with meshoptimizer (error 0.05 % of each mesh's size) and encoded it with meshopt compression.

Object names are unchanged from the source.

## nerves-ligaments.glb

### Source

The same Z-Anatomy file as `head-neck.glb` above (same repository, commit and checksums).

### Changes made

`nerves-ligaments.glb`, the nerves and ligaments of the trunk, head and neck, was produced in two steps: `scripts/export-nerves-ligaments.py` (Blender 4.5) exported them to glTF without materials, and `scripts/extract-nerves-ligaments.mjs` built the final file:

1. Drew the nerves, which are curves in the source, with less detail (as for `vessels.glb`) and turned them into meshes.
2. Kept both sides of the cranial nerves, the accessory, intercostal, iliohypogastric and ilio-inguinal nerves, the sympathetic trunk with its ganglia and nerves, and the spinal ganglia, and the joints of the vertebral column, the thorax and the skull (intervertebral discs, longitudinal, flaval, interspinous, supraspinous, intertransverse and nuchal ligaments, the intercostal membranes, the costovertebral ligaments and the temporomandibular joint). Removed the brachial and lumbosacral plexuses and the limb joints, which the limb models above have, the parts the lower-limb model has under its own names (the iliohypogastric and ilio-inguinal nerves and the intercornual ligaments), and the vestibulocochlear nerve and its branches, which lie in the inner ear (see `head-neck.glb`).
3. Merged the objects into two groups, "Nerves" and "Ligaments", and aligned them to the Open3D models as for `head-neck.glb`.
4. Replaced the materials with two flat materials (nerve and ligament), simplified the geometry with meshoptimizer (error 0.05 % for the nerves and 0.5 % for the ligaments) and encoded it with meshopt compression.

Object names are unchanged from the source.

## attachments.glb

### Source

"Open3DModel - Muscle attachments - English labels" by Open3D project, Eungyeol Lee, LUMC, Jan Kooloos, RadboudUMC et al, license: CC BY-SA 4.0

- Model page: https://anatomytool.org/content/open3dmodel-muscle-attachments-english-labels (version March 2026)
- Downloaded file: https://caskanatomy.info/open3dviewer/3dmodels/insertions-and-origins/insertions-and-origins.glb
  - Last-Modified: 2026-06-12, downloaded 2026-10-03
  - SHA-256: `ee4dcc029c54e6989fb2b5b1e60e7671f88f5807eb9cdb253c9195489324213a`

### Changes made

`attachments.glb` was produced with `scripts/extract-attachments.mjs`:

1. Kept only the origin and insertion patches of the muscles listed in `src/data/muscles.json` (`attachmentMeshes`). All bones, textures and other structures were removed.
2. Replaced the materials with one plain material. The patches keep their vertex colours (red = origin, blue = insertion).
3. Re-encoded the geometry with meshopt compression instead of Draco.

Node names are unchanged from the source, including its typos ("Extensor hallucis longus brevis" is the extensor hallucis longus; "Extensor hallucis brevis brevis" is the extensor hallucis brevis).
