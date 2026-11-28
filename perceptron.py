"""Single perceptron as a 3D diagram.

Run:  blender --background --python perceptron.py      (or paste into Blender's Text Editor)
Saves perceptron.blend next to this script.
"""
import math
import os

import bpy
from mathutils import Vector

# ---------------------------------------------------------------- data
WEIGHTS = {"In_1": +1.6, "In_2": -0.8, "In_3": +0.4, "In_4": -2.0}
INPUTS = {name: 1.0 for name in WEIGHTS}           # all inputs are 1
MAX_WIRE_RADIUS = 0.03                              # radius of the |w|-max wire

# Weighted sum, worked by hand: 1.6 - 0.8 + 0.4 - 2.0 = -0.8
weighted_sum = sum(WEIGHTS[n] * INPUTS[n] for n in WEIGHTS)
assert math.isclose(weighted_sum, -0.8, abs_tol=1e-9), weighted_sum
fires = weighted_sum > 0                            # step activation: > 0 fires

# ---------------------------------------------------------------- reset scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, emission_strength=0.0, emission_color=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.4
    emit_col = emission_color or color
    bsdf.inputs["Emission Color"].default_value = (*emit_col, 1.0)
    bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = (*color, 1.0)               # viewport solid colour
    return mat


def sphere(name, radius, location, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=location,
                                         segments=48, ring_count=24)
    obj = bpy.context.active_object
    obj.name = obj.data.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def wire(name, start, end, radius, mat):
    start, end = Vector(start), Vector(end)
    axis = end - start
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=axis.length,
                                        location=(start + end) / 2, vertices=32)
    obj = bpy.context.active_object
    obj.name = obj.data.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------- materials
WARM = (1.0, 0.25, 0.05)     # orange-red  -> positive weight
COOL = (0.05, 0.35, 1.0)     # blue        -> negative weight
mat_input = material("M_Input", (0.8, 0.8, 0.8))
mat_neuron = material("M_Neuron", (0.9, 0.85, 0.6))
mat_pos = material("M_Wire_Positive", WARM)
mat_neg = material("M_Wire_Negative", COOL)
if fires:
    mat_out = material("M_Out_On", (0.1, 1.0, 0.2), emission_strength=8.0)
else:
    mat_out = material("M_Out_Off", (0.08, 0.08, 0.08), emission_strength=0.0,
                       emission_color=(0.0, 0.0, 0.0))

# ---------------------------------------------------------------- geometry (metres)
input_z = {"In_1": 0.6, "In_2": 0.2, "In_3": -0.2, "In_4": -0.6}
INPUT_X, NEURON_POS, OUT_POS = -1.0, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0)

for name, z in input_z.items():
    sphere(name, 0.06, (INPUT_X, 0.0, z), mat_input)
sphere("Neuron", 0.12, NEURON_POS, mat_neuron)
sphere("Out", 0.06, OUT_POS, mat_out)

max_abs = max(abs(w) for w in WEIGHTS.values())
for name, w in WEIGHTS.items():
    r = MAX_WIRE_RADIUS * abs(w) / max_abs          # thickness proportional to |w|
    wire(f"Wire_{name}", (INPUT_X, 0.0, input_z[name]), NEURON_POS, r,
         mat_pos if w > 0 else mat_neg)

# ---------------------------------------------------------------- camera + light
bpy.ops.object.camera_add(location=(0, -4.2, 0.3), rotation=(math.radians(86), 0, 0))
scene.camera = bpy.context.active_object
bpy.ops.object.light_add(type="AREA", location=(0, -2, 2.5))
bpy.context.active_object.data.energy = 300
bpy.context.active_object.data.size = 3

# ---------------------------------------------------------------- report
print(f"Weighted sum = {weighted_sum:+.1f}  ->  Out is {'ON (green)' if fires else 'OFF (dark grey)'}")
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "perceptron.blend")
bpy.ops.wm.save_as_mainfile(filepath=out)
print("Saved", out)
