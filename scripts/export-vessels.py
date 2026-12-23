# Exports the arteries, veins and heart from Z-Anatomy's Startup.blend to an intermediate glTF for
# scripts/extract-vessels.mjs, which picks the ones the Open3D limb models do not have.
# Needs Blender's Python module (pip install "bpy==4.5.*", Python 3.11).
# Usage: python scripts/export-vessels.py <path/to/Startup.blend> <out.glb>
# Source and licence: public/models/ATTRIBUTION.md

import json
import re
import sys

import bpy
from mathutils import Vector

blend, out = sys.argv[-2:]
bpy.ops.wm.open_mainfile(filepath=blend)

ROOTS = ['Arterial system.g', 'Venous system.g']
# Label anchors (".j"), unnamed objects ("?"), the inside of the heart, which its walls hide, and the
# branches inside the lungs and kidneys.
SKIP = re.compile(r'\.j$|\?|leaflet|papillary muscle|of (left|right) (lung|kidney)$', re.IGNORECASE)
# The vessels inside the skull and the spinal canal: groups, and vessels whose branches run there.
SKIP_GROUPS = {'Cranial veins.g', 'Cerebral arterial circle.g', 'Arteries of spinal cord.g'}
INNER_BRANCHES = {'Internal carotid artery.r', 'Internal carotid artery.l', 'Vertebral artery.r', 'Vertebral artery.l'}
# Vertices around a vessel: 4 + 2 * BEVEL_RESOLUTION; steps per curve segment: CURVE_RESOLUTION.
BEVEL_RESOLUTION, CURVE_RESOLUTION = 2, 4
# Reference bones for aligning the model to the Open3D models (as in export-head-neck.py).
REFERENCE = ['Atlas (C1)', 'Axis (C2)', 'Vertebra C3', 'Vertebra C4', 'Vertebra C5', 'Vertebra C6', 'Vertebra C7', 'Vertebra T1', 'Clavicle.r']

for layer_collection in bpy.context.view_layer.layer_collection.children:
    layer_collection.exclude = False

# The vessels are bevelled curves, nested along their branches; the heart's chambers are meshes.
vessels = {}


def collect(parent):
    for child in parent.children:
        if child.name in SKIP_GROUPS:
            continue
        if child.type in ('MESH', 'CURVE') and not SKIP.search(child.name):
            vessels[child.name] = child
        if child.name not in INNER_BRANCHES:
            collect(child)


for root in ROOTS:
    collect(bpy.data.objects[root])

# Z-Anatomy draws each vessel with 12 vertices around and 12 steps per curve segment: four times the
# detail the app needs, at this size, and a much bigger model.
for o in vessels.values():
    if o.type == 'CURVE':
        o.data.bevel_resolution = BEVEL_RESOLUTION
        o.data.resolution_u = CURVE_RESOLUTION

bpy.ops.object.select_all(action='DESELECT')
for o in vessels.values():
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
            'vessels': {name: bounds(o) for name, o in sorted(vessels.items())},
            'reference': {name: bounds(bpy.data.objects[name]) for name in REFERENCE},
        },
        f,
        indent=1,
    )
print(f'Exported {len(vessels)} vessels to {out}')
