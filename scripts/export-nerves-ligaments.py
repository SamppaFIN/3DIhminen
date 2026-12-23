# Exports the nerves and ligaments of the trunk, head and neck from Z-Anatomy's Startup.blend to an
# intermediate glTF for scripts/extract-nerves-ligaments.mjs. The limb nerves and ligaments come with
# the Open3D limb models, so the brachial and lumbosacral plexuses and the limb joints are not exported.
# Needs Blender's Python module (pip install "bpy==4.5.*", Python 3.11).
# Usage: python scripts/export-nerves-ligaments.py <path/to/Startup.blend> <out.glb>
# Source and licence: public/models/ATTRIBUTION.md

import json
import sys

import bpy
from mathutils import Vector

blend, out = sys.argv[-2:]
bpy.ops.wm.open_mainfile(filepath=blend)

GROUPS = {
    'Nerves': [
        'Cranial nerves.g',
        'Cervical nerves.g',
        'Thoracic nerves.g',
        'Lumbar nerves.g',
        'Autonomic division of peripheral nervous system.g',
        'Ganglia.g',
    ],
    'Ligaments': ['Joints of vertebral column.g', 'Thoracic joints.g', 'Joints of skull.g'],
}
# The nerves of the inner ear: Z-Anatomy adapted its inner ear from a model under a non-commercial
# licence (CC BY-NC-SA), which the app does not include (as for head-neck.glb).
SKIP = {
    'Vestibulocochlear nerve (VIII).r',
    'Vestibulocochlear nerve (VIII).l',
    'Cochlear nerve',
    'Cochlear nerve.l',
    'Vestibular nerve.r',
    'Vestibular nerve.l',
}
# Vertices around a nerve: 4 + 2 * BEVEL_RESOLUTION; steps per curve segment: CURVE_RESOLUTION
# (as in export-vessels.py).
BEVEL_RESOLUTION, CURVE_RESOLUTION = 2, 4
# Reference bones for aligning the model to the Open3D models (as in export-head-neck.py).
REFERENCE = ['Atlas (C1)', 'Axis (C2)', 'Vertebra C3', 'Vertebra C4', 'Vertebra C5', 'Vertebra C6', 'Vertebra C7', 'Vertebra T1', 'Clavicle.r']

for layer_collection in bpy.context.view_layer.layer_collection.children:
    layer_collection.exclude = False

parts = {}


def collect(parent, group):
    for child in parent.children:
        # Label anchors end in ".j".
        if child.name in SKIP:
            continue
        if child.type in ('MESH', 'CURVE') and not child.name.endswith('.j'):
            parts[child.name] = (child, group)
        collect(child, group)


for group, roots in GROUPS.items():
    for root in roots:
        collect(bpy.data.objects[root], group)

for o, _ in parts.values():
    if o.type == 'CURVE':
        o.data.bevel_resolution = BEVEL_RESOLUTION
        o.data.resolution_u = CURVE_RESOLUTION

bpy.ops.object.select_all(action='DESELECT')
for o, _ in parts.values():
    o.hide_set(False)
    o.hide_viewport = False
    o.select_set(True)

# export_apply turns the curves into meshes, with their bevel.
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_materials='NONE',
    export_animations=False,
)


# Bounds in the glTF frame (Blender x, z, -y).
def bounds(o):
    corners = [o.matrix_world @ Vector(c) for c in o.bound_box]
    points = [(c.x, c.z, -c.y) for c in corners]
    return [[min(p[i] for p in points) for i in range(3)], [max(p[i] for p in points) for i in range(3)]]


with open(out + '.json', 'w') as f:
    json.dump(
        {
            'parts': {name: {'group': group, 'bounds': bounds(o)} for name, (o, group) in sorted(parts.items())},
            'reference': {name: bounds(bpy.data.objects[name]) for name in REFERENCE},
        },
        f,
        indent=1,
    )
print(f'Exported {len(parts)} nerves and ligaments to {out}')
