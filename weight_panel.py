"""Mark I Perceptron weight panel section: 8 x 8 potentiometer knobs on a steel panel.

Run:  blender --background --python weight_panel.py      (or `python3 weight_panel.py` with the bpy module)
Saves weight_panel.blend next to this script.

Axes: panel lies in the XZ plane, front face looks toward -Y. Knob axes point along -Y,
so each knob's rotation is a pure rotation about Y (rotation_euler.y = angle).
"""
import math
import os

import bpy
import bmesh  # after bpy: the pip bpy module only exposes bmesh once bpy is loaded
from mathutils import Matrix

# ---------------------------------------------------------------- spec (metres)
PANEL_W, PANEL_H, PANEL_T = 1.28, 0.64, 0.04
COLS, ROWS = 8, 8
PITCH_X, PITCH_Z = 0.14, 0.07
KNOB_R, KNOB_H = 0.025, 0.03
NOTCH_W, NOTCH_L, NOTCH_D = 0.004, 0.018, 0.002   # white pointer notch on the knob face

FRONT_Y = -PANEL_T / 2                 # panel front face plane
KNOB_Y = FRONT_Y - KNOB_H / 2          # knob centre: back face flush with panel front


def knob_angle(n):
    """Rotation rule from the spec, in degrees."""
    return ((n * 37) % 270) - 135


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, metallic=0.0, roughness=0.5):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    mat.diffuse_color = (*color, 1.0)
    return mat


mat_steel = material("M_Steel_DarkGrey", (0.12, 0.12, 0.13), metallic=0.8, roughness=0.45)
mat_knob = material("M_Knob_Black", (0.01, 0.01, 0.01), roughness=0.35)
mat_notch = material("M_Notch_White", (0.95, 0.95, 0.95), roughness=0.4)

# ---------------------------------------------------------------- panel
panel_mesh = bpy.data.meshes.new("Weight_Panel")
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.scale(bm, vec=(PANEL_W, PANEL_T, PANEL_H), verts=bm.verts)
bm.to_mesh(panel_mesh)
bm.free()
panel = bpy.data.objects.new("Weight_Panel", panel_mesh)
panel.data.materials.append(mat_steel)
scene.collection.objects.link(panel)

# ---------------------------------------------------------------- one shared knob mesh
# Built in local space with the knob axis along -Y and the notch pointing +Z at 0 deg.
knob_mesh = bpy.data.meshes.new("Knob_Mesh")
knob_mesh.materials.append(mat_knob)
knob_mesh.materials.append(mat_notch)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=KNOB_R, radius2=KNOB_R,
                      depth=KNOB_H, matrix=Matrix.Rotation(math.radians(90), 4, "X"))
for f in bm.faces:
    f.material_index = 0
    f.smooth = len(f.verts) == 4      # smooth the sides, keep caps flat
notch = bmesh.ops.create_cube(bm, size=1.0)["verts"]
bmesh.ops.scale(bm, vec=(NOTCH_W, NOTCH_D, NOTCH_L), verts=notch)
# Sits on the knob face (y = -KNOB_H/2), running from near the centre toward the rim.
bmesh.ops.translate(bm, vec=(0, -KNOB_H / 2 - NOTCH_D / 2, KNOB_R - NOTCH_L / 2 - 0.003),
                    verts=notch)
notch_set = set(notch)
for f in bm.faces:
    if all(v in notch_set for v in f.verts):
        f.material_index = 1
bm.to_mesh(knob_mesh)
bm.free()

# ---------------------------------------------------------------- 64 knobs, numbered L->R, T->B
knob_col = bpy.data.collections.new("Knobs")
scene.collection.children.link(knob_col)
x0 = -(COLS - 1) / 2 * PITCH_X        # grid centred on the panel
z0 = (ROWS - 1) / 2 * PITCH_Z
for n in range(ROWS * COLS):
    row, col = divmod(n, COLS)
    knob = bpy.data.objects.new(f"Knob_{n:02d}", knob_mesh)   # linked instance
    knob.location = (x0 + col * PITCH_X, KNOB_Y, z0 - row * PITCH_Z)
    knob.rotation_euler = (0.0, math.radians(knob_angle(n)), 0.0)
    knob["knob_index"] = n
    knob["angle_deg"] = knob_angle(n)
    knob_col.objects.link(knob)

# ---------------------------------------------------------------- camera + light
cam_data = bpy.data.cameras.new("Camera")
cam_data.lens = 50
cam = bpy.data.objects.new("Camera", cam_data)
cam.location = (0.35, -2.2, 0.35)
cam.rotation_euler = (math.radians(81), 0, math.radians(9))
scene.collection.objects.link(cam)
scene.camera = cam
light_data = bpy.data.lights.new("Key", "AREA")
light_data.energy = 250
light_data.size = 2.0
light = bpy.data.objects.new("Key", light_data)
light.location = (-0.8, -1.6, 1.4)
light.rotation_euler = (math.radians(50), 0, math.radians(-30))
scene.collection.objects.link(light)

# ---------------------------------------------------------------- report
assert len([o for o in bpy.data.objects if o.name.startswith("Knob_")]) == 64
for n in (1, 10, 63):
    print(f"Knob_{n:02d}: angle = {knob_angle(n):+d} deg")
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "weight_panel.blend")
bpy.ops.wm.save_as_mainfile(filepath=out)
print("Saved", out)
