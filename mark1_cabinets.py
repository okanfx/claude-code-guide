"""Mark I Perceptron (Cornell, 1960) - grey-box cabinets with simple period materials.

Run:  blender --background --python mark1_cabinets.py   (or `python3 mark1_cabinets.py` with the bpy module)
Writes mark1_cabinets.blend, mark1_front.png and mark1_three_quarter.png next to this script.

Axes: X = width (left -> right as seen from the front), Y = depth (front face toward -Y), Z = up.
Overall envelope: X -1.7..1.7, Y -0.32..0.32, Z 0..2.0  ->  3.4 x 0.64 x 2.0 m.
All front hardware sits on panels recessed 0.075 m behind the front frame, so nothing
projects past the 0.64 m depth.
"""
import math
import os

import bpy
import bmesh  # after bpy: the pip bpy module only exposes bmesh once bpy is loaded
from mathutils import Matrix, Vector

OUT_DIR = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- envelope (metres)
W, H, D = 3.4, 2.0, 0.64
X_L, X_R = -W / 2, W / 2
Y_FRONT, Y_BACK = -D / 2, D / 2          # -0.32 / +0.32 (nameplate faces reach Y_FRONT)
FRAME_F = -0.31                          # front of frame: stiles, header, plinth
BODY_F = -0.24                           # front of the cabinet carcass
PLATE_F = -0.245                         # front of the zone panels (hardware mounts here)
PLINTH_TOP, HEADER_BOT = 0.12, 1.72      # usable panel height: 0.12 .. 1.72
STILE = 0.04
SEAM = 0.002                             # half-gap so the two cabinets read as separate boxes

# Cabinet split and zone interiors (x ranges inside the stiles), left -> right.
CABINETS = {"Cabinet_Left": (X_L, 0.0), "Cabinet_Right": (0.0, X_R)}
DIVIDERS = {"Cabinet_Left": [-0.85], "Cabinet_Right": [0.65, 1.25]}
ZONES = [  # name, x0, x1
    ("Zone_Monitor", -1.66, -0.87),
    ("Zone_Plugboard", -0.83, -0.04),
    ("Zone_Potentiometers", 0.04, 0.63),
    ("Zone_Response", 0.67, 1.23),
    ("Zone_Meters", 1.27, 1.66),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- materials
def material(name, color, metallic=0.0, rough=0.5, emit=0.0):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1.0)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*color, 1.0)
    return m


M_PAINT = material("M_Paint_GreyGreen", (0.075, 0.095, 0.08), metallic=0.25, rough=0.55)
M_PANEL = material("M_Paint_GreyGreen_Panel", (0.10, 0.125, 0.105), metallic=0.25, rough=0.5)
M_PLINTH = material("M_Paint_Plinth", (0.02, 0.025, 0.022), rough=0.7)
M_BAKELITE = material("M_Bakelite_Black", (0.01, 0.01, 0.01), rough=0.3)
M_CHROME = material("M_Chrome", (0.8, 0.8, 0.8), metallic=1.0, rough=0.2)
M_ALU = material("M_Aluminium_Brushed", (0.7, 0.7, 0.68), metallic=1.0, rough=0.35)
M_WHITE = material("M_Enamel_White", (0.85, 0.83, 0.78), rough=0.35)
M_INK = material("M_Ink_Black", (0.015, 0.015, 0.015), rough=0.6)
M_LAMP_OFF = material("M_Lamp_Glass_Off", (0.22, 0.17, 0.09), rough=0.15)
M_LAMP_ON = material("M_Lamp_Glass_On", (1.0, 0.6, 0.18), rough=0.15, emit=6.0)
M_RESP_OFF = material("M_Response_Glass_Off", (0.18, 0.05, 0.03), rough=0.15)
M_RESP_ON = material("M_Response_Glass_On", (1.0, 0.22, 0.06), rough=0.15, emit=10.0)
M_FLOOR = material("M_Floor", (0.22, 0.22, 0.21), rough=0.8)
M_CORDS = [material(f"M_Cord_{n}", c, rough=0.45) for n, c in [
    ("Red", (0.45, 0.03, 0.02)), ("Black", (0.012, 0.012, 0.012)), ("Yellow", (0.6, 0.42, 0.04)),
    ("White", (0.7, 0.7, 0.65)), ("Blue", (0.03, 0.08, 0.3))]]


# ---------------------------------------------------------------- mesh helpers
def _tag(bm, verts, mi, smooth_sides=False):
    vs = set(verts)
    for f in bm.faces:
        if all(v in vs for v in f.verts):
            f.material_index = mi
            if smooth_sides:
                f.smooth = len(f.verts) == 4


def add_box(bm, size, center, mi=0):
    v = bmesh.ops.create_cube(bm, size=1.0)["verts"]
    bmesh.ops.scale(bm, vec=size, verts=v)
    bmesh.ops.translate(bm, vec=center, verts=v)
    _tag(bm, v, mi)


def add_cyl_y(bm, r, depth, y_back=0.0, x=0.0, z=0.0, mi=0, segs=32):
    """Cylinder on the Y axis whose back face is at y_back and which projects toward -Y."""
    m = Matrix.Translation((x, y_back - depth / 2, z)) @ Matrix.Rotation(math.radians(90), 4, "X")
    v = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r,
                              depth=depth, matrix=m)["verts"]
    _tag(bm, v, mi, smooth_sides=True)


def add_dome_y(bm, r, y_center, squash=0.6, mi=0):
    m = Matrix.Translation((0, y_center, 0)) @ Matrix.Diagonal((1, squash, 1, 1))
    v = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r, matrix=m)["verts"]
    vs = set(v)
    for f in bm.faces:
        if all(x in vs for x in f.verts):
            f.material_index, f.smooth = mi, True


def mesh(name, mats, build):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build(bm)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    return me


def place(name, data, loc, parent=None, rot=(0.0, 0.0, 0.0), coll=None):
    o = bpy.data.objects.new(name, data)
    (coll or scene.collection).objects.link(o)
    loc = Vector(loc)
    if parent is not None:          # parents are never rotated, so a plain offset is exact
        o.parent = parent
        loc = loc - parent.location
    o.location = loc
    o.rotation_euler = rot
    return o


# ---------------------------------------------------------------- cabinets
col_cab = bpy.data.collections.new("Cabinets")
scene.collection.children.link(col_cab)

for cab_name, (x0, x1) in CABINETS.items():
    cx = (x0 + x1) / 2
    # Frame pieces stop SEAM short of the shared edge, leaving a visible joint between cabinets.
    fx0 = x0 + (SEAM if x0 == 0.0 else 0.0)
    fx1 = x1 - (SEAM if x1 == 0.0 else 0.0)
    fd, fy = BODY_F - FRAME_F, (BODY_F + FRAME_F) / 2

    def build(bm, x0=x0, x1=x1, fx0=fx0, fx1=fx1, cx=cx, cab_name=cab_name):
        add_box(bm, (x1 - x0, Y_BACK - BODY_F, H), ((x0 + x1) / 2 - cx, (Y_BACK + BODY_F) / 2, H / 2))
        add_box(bm, (fx1 - fx0, fd, H - HEADER_BOT), ((fx0 + fx1) / 2 - cx, fy, (H + HEADER_BOT) / 2))
        add_box(bm, (fx1 - fx0, fd, PLINTH_TOP), ((fx0 + fx1) / 2 - cx, fy, PLINTH_TOP / 2), mi=1)
        for sx0 in (fx0, fx1 - STILE):           # outer stiles
            add_box(bm, (STILE, fd, HEADER_BOT - PLINTH_TOP),
                    (sx0 + STILE / 2 - cx, fy, (HEADER_BOT + PLINTH_TOP) / 2))
        for dx in DIVIDERS[cab_name]:            # zone dividers
            add_box(bm, (STILE, fd, HEADER_BOT - PLINTH_TOP),
                    (dx - cx, fy, (HEADER_BOT + PLINTH_TOP) / 2))

    place(cab_name, mesh(cab_name, [M_PAINT, M_PLINTH], build), (cx, 0.0, 0.0), coll=col_cab)


# ---------------------------------------------------------------- zones
col_zone = bpy.data.collections.new("Zones")
scene.collection.children.link(col_zone)
zone = {}
for name, x0, x1 in ZONES:
    z = bpy.data.objects.new(name, None)
    z.empty_display_type, z.empty_display_size = "PLAIN_AXES", 0.1
    z.location = ((x0 + x1) / 2, PLATE_F, (PLINTH_TOP + HEADER_BOT) / 2)
    z["x_min"], z["x_max"] = x0, x1
    col_zone.objects.link(z)
    zone[name] = z
    if name != "Zone_Plugboard":  # the plugboard gets a door instead
        plate = mesh(f"{name}_Panel", [M_PANEL], lambda bm, x0=x0, x1=x1: add_box(
            bm, (x1 - x0, BODY_F - PLATE_F, HEADER_BOT - PLINTH_TOP), (0, 0, 0)))
        place(f"{name}_Panel", plate, ((x0 + x1) / 2, (PLATE_F + BODY_F) / 2,
                                       (PLINTH_TOP + HEADER_BOT) / 2), zone[name], coll=col_zone)


def cx_of(name):
    return zone[name].location.x


def nameplate(label, text, x, width, text_size, parent):
    zc = (H + HEADER_BOT) / 2
    plate = mesh(f"{label}_Plate", [M_ALU, M_CHROME], lambda bm: (
        add_box(bm, (width, 0.008, 0.15), (0, 0, 0)),
        [add_cyl_y(bm, 0.006, 0.002, -0.004, sx * (width / 2 - 0.02), sz * 0.055, mi=1, segs=12)
         for sx in (-1, 1) for sz in (-1, 1)]))
    place(f"{label}_Plate", plate, (x, FRAME_F - 0.004, zc), parent, coll=col_zone)
    cu = bpy.data.curves.new(label, "FONT")
    cu.body, cu.size, cu.extrude = text, text_size, 0.0009
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    cu.materials.append(M_INK)
    place(label, cu, (x, Y_FRONT + 0.0009, zc), parent, rot=(math.radians(90), 0, 0), coll=col_zone)


# ---- (1) Zone_Monitor: 10 x 10 lamp grid (showing a letter, as the retina display did) + toggles
mon = zone["Zone_Monitor"]
LETTER = ["..........",
          "..XXXXXX..",
          ".XX....XX.",
          ".X........",
          ".X........",
          ".X........",
          ".X........",
          ".XX....XX.",
          "..XXXXXX..",
          ".........."]


def lamp_mesh(name, glass, bezel_r, lens_r, depth):
    return mesh(name, [M_CHROME, glass], lambda bm: (
        add_cyl_y(bm, bezel_r, depth, 0.0), add_dome_y(bm, lens_r, -depth, mi=1)))


mon_on = lamp_mesh("Mon_Lamp_On", M_LAMP_ON, 0.021, 0.015, 0.008)
mon_off = lamp_mesh("Mon_Lamp_Off", M_LAMP_OFF, 0.021, 0.015, 0.008)
for r in range(10):
    for c in range(10):
        lit = LETTER[r][c] == "X"
        place(f"Mon_Lamp_{r * 10 + c:02d}", mon_on if lit else mon_off,
              (cx_of("Zone_Monitor") + (c - 4.5) * 0.06, PLATE_F, 1.62 - r * 0.06), mon)


def switch_mesh(name, up):
    th = math.radians(60 if up else 120)   # lever direction: forward, tilted up or down
    d = Vector((0, -math.sin(th), math.cos(th)))
    lever_len, base_d = 0.03, 0.006

    def build(bm):
        add_cyl_y(bm, 0.009, base_d, 0.0, mi=0, segs=6)                 # hex nut
        m = (Matrix.Translation(Vector((0, -base_d, 0)) + d * lever_len / 2)
             @ Matrix.Rotation(th, 4, "X"))
        v = bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.0035,
                                  radius2=0.0025, depth=lever_len, matrix=m)["verts"]
        _tag(bm, v, 0, smooth_sides=True)
        add_box(bm, (0.05, 0.001, 0.012), (0, -0.0005, -0.028), mi=1)    # white legend strip
    return mesh(name, [M_CHROME, M_WHITE], build)


sw_up, sw_down = switch_mesh("Switch_Up", True), switch_mesh("Switch_Down", False)
for r in range(5):
    for c in range(8):
        n = r * 8 + c
        place(f"Mon_Switch_{n:02d}", sw_up if (r * 3 + c * 5) % 4 < 2 else sw_down,
              (cx_of("Zone_Monitor") + (c - 3.5) * 0.085, PLATE_F, 0.86 - r * 0.15), mon)

# ---- (2) Zone_Plugboard: door, jack field, hanging patch cords, MARK I nameplate
plug = zone["Zone_Plugboard"]
_, px0, px1 = ZONES[1]
DOOR_F = -0.25
door = mesh("Plugboard_Door", [M_PANEL], lambda bm: add_box(
    bm, (px1 - px0 - 0.012, BODY_F - DOOR_F, HEADER_BOT - PLINTH_TOP - 0.012), (0, 0, 0)))
place("Plugboard_Door", door, ((px0 + px1) / 2, (DOOR_F + BODY_F) / 2,
                               (PLINTH_TOP + HEADER_BOT) / 2), plug)

JACK_COLS, JACK_ROWS, JPX, JPZ = 10, 24, 0.062, 0.054
jack_x0 = (px0 + px1) / 2 - 0.035 - (JACK_COLS - 1) / 2 * JPX   # shifted left to clear the handle
jack_z0 = 1.63
jack_mesh = mesh("Jack", [M_CHROME, M_BAKELITE], lambda bm: (
    add_cyl_y(bm, 0.009, 0.003, 0.0, segs=16), add_cyl_y(bm, 0.0055, 0.006, 0.0, mi=1, segs=16)))


def jack_pos(c, r):
    return Vector((jack_x0 + c * JPX, DOOR_F, jack_z0 - r * JPZ))


for r in range(JACK_ROWS):
    for c in range(JACK_COLS):
        place(f"Jack_{r * JACK_COLS + c:03d}", jack_mesh, jack_pos(c, r), plug)

# 14 patch cords between distinct jacks, picked by a fixed rule (deterministic, no RNG).
PLUG_LEN = 0.022
plug_mesh = mesh("Patch_Plug", [M_BAKELITE, M_CHROME], lambda bm: (
    add_cyl_y(bm, 0.0095, PLUG_LEN, 0.0), add_cyl_y(bm, 0.004, 0.006, -PLUG_LEN, mi=1, segs=12)))
# (column, row) of each end; every jack is used at most once.
cords = [((0, 0), (3, 6)), ((1, 1), (5, 9)), ((2, 0), (6, 4)), ((3, 2), (8, 11)),
         ((4, 1), (9, 7)), ((5, 3), (1, 12)), ((6, 2), (2, 10)), ((7, 0), (4, 14)),
         ((8, 3), (0, 15)), ((9, 1), (7, 13)), ((0, 5), (6, 17)), ((2, 6), (9, 19)),
         ((4, 8), (1, 20)), ((5, 7), (8, 16))]
_ends = [j for pair in cords for j in pair]
assert len(cords) >= 12 and len(set(_ends)) == len(_ends), "patch cords must use distinct jacks"

Y_CORD_END, Y_CORD_OUT = DOOR_F - PLUG_LEN, -0.296   # cord stays behind the frame front (-0.31)
for i, (ja, jb) in enumerate(cords, start=1):
    a, b = jack_pos(*ja), jack_pos(*jb)
    for tag, p in (("A", a), ("B", b)):
        place(f"Plug_{i:02d}_{tag}", plug_mesh, p, plug)
    sag = 0.14 + 0.05 * (i % 4)
    zm = max(min(a.z, b.z) - sag, PLINTH_TOP + 0.06)
    cu = bpy.data.curves.new(f"Cord_{i:02d}", "CURVE")
    cu.dimensions, cu.resolution_u = "3D", 24
    cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = 0.0045, 3, True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(2)
    pa, pm, pb = sp.bezier_points
    for bp, co in ((pa, a), (pb, b)):
        bp.co = (co.x, Y_CORD_END, co.z)
        bp.handle_left_type = bp.handle_right_type = "FREE"
        bp.handle_left = bp.handle_right = (co.x, Y_CORD_OUT, co.z - 0.07)
    # Explicit level handles: every control point has y >= Y_CORD_OUT, so the curve (inside
    # their convex hull) can't bulge past the frame the way AUTO handles did.
    pm.co = ((a.x + b.x) / 2, Y_CORD_OUT, zm)
    pm.handle_left_type = pm.handle_right_type = "FREE"
    t = Vector(((b.x - a.x) / 4, 0, 0))
    pm.handle_left, pm.handle_right = Vector(pm.co) - t, Vector(pm.co) + t
    cu.materials.append(M_CORDS[i % len(M_CORDS)])
    place(f"Cord_{i:02d}", cu, (0, 0, 0), plug)

handle = mesh("Door_Handle", [M_CHROME], lambda bm: (
    add_box(bm, (0.016, 0.012, 0.30), (0, -0.034, 0)),
    add_cyl_y(bm, 0.008, 0.028, 0.0, z=0.13), add_cyl_y(bm, 0.008, 0.028, 0.0, z=-0.13)))
place("Door_Handle", handle, (px1 - 0.05, DOOR_F, 0.92), plug)
nameplate("Nameplate_MARK_I", "MARK I", cx_of("Zone_Plugboard"), 0.52, 0.1, plug)

# ---- (3) Zone_Potentiometers: 6 columns x 16 rows of knobs + PERCEPTRON nameplate
pots = zone["Zone_Potentiometers"]
KNOB_R, KNOB_H = 0.02, 0.025


def knob_build(bm):
    add_cyl_y(bm, 0.024, 0.003, 0.0, mi=0, segs=32)                 # skirt
    add_cyl_y(bm, KNOB_R, KNOB_H, -0.003, mi=0, segs=32)
    add_box(bm, (0.0035, 0.0015, 0.014), (0, -0.003 - KNOB_H - 0.00075, 0.008), mi=1)


knob_mesh = mesh("Pot_Knob", [M_BAKELITE, M_WHITE], knob_build)
POT_COLS, POT_ROWS = 6, 16
for r in range(POT_ROWS):
    for c in range(POT_COLS):
        n = r * POT_COLS + c
        ang = ((n * 37) % 270) - 135
        o = place(f"Pot_{n:03d}", knob_mesh,
                  (cx_of("Zone_Potentiometers") + (c - 2.5) * 0.09, PLATE_F, 1.62 - r * 0.088),
                  pots, rot=(0, math.radians(ang), 0))
        o["angle_deg"] = ang
nameplate("Nameplate_PERCEPTRON", "PERCEPTRON", cx_of("Zone_Potentiometers"), 0.56, 0.072, pots)

# ---- (4) Zone_Response: 8 large indicator lamps in a row, legend strips, louvre grille
resp = zone["Zone_Response"]
r_on = lamp_mesh("Resp_Lamp_On", M_RESP_ON, 0.03, 0.024, 0.012)
r_off = lamp_mesh("Resp_Lamp_Off", M_RESP_OFF, 0.03, 0.024, 0.012)
legend = mesh("Resp_Legend", [M_WHITE], lambda bm: add_box(bm, (0.05, 0.001, 0.016), (0, -0.0005, 0)))
RESPONSE = [1, 0, 0, 1, 0, 1, 1, 0]
for i, lit in enumerate(RESPONSE, start=1):
    x = cx_of("Zone_Response") + (i - 4.5) * 0.068
    place(f"Resp_Lamp_{i}", r_on if lit else r_off, (x, PLATE_F, 1.42), resp)
    place(f"Resp_Legend_{i}", legend, (x, PLATE_F, 1.355), resp)
louvre = mesh("Louvre_Slat", [M_PAINT], lambda bm: add_box(bm, (0.44, 0.014, 0.008), (0, -0.007, 0)))
for i in range(14):
    place(f"Resp_Louvre_{i:02d}", louvre, (cx_of("Zone_Response"), PLATE_F, 0.30 + i * 0.045), resp,
          rot=(math.radians(-25), 0, 0))

# ---- (5) Zone_Meters: 3 round analogue meters, white faces, black needles
mets = zone["Zone_Meters"]
BEZ_D, FACE_D = 0.035, 0.002


def meter_build(bm):
    add_cyl_y(bm, 0.165, BEZ_D, 0.0, mi=0, segs=64)                    # bakelite case
    add_cyl_y(bm, 0.145, FACE_D, -BEZ_D, mi=1, segs=64)                # white dial
    face_f = -BEZ_D - FACE_D
    for t in range(11):                                                 # scale ticks, -50..+50 deg
        a = math.radians(-50 + t * 10)
        L = 0.022 if t % 5 == 0 else 0.013
        v = bmesh.ops.create_cube(bm, size=1.0)["verts"]
        bmesh.ops.scale(bm, vec=(0.0025, 0.001, L), verts=v)
        bmesh.ops.translate(bm, vec=(0, 0, 0.125 - L / 2), verts=v)
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, "Y"), verts=v)
        bmesh.ops.translate(bm, vec=(0, face_f - 0.0005, -0.03), verts=v)
        _tag(bm, v, 2)
    add_cyl_y(bm, 0.012, 0.004, face_f, z=-0.03, mi=2, segs=24)         # needle pivot cap


meter_mesh = mesh("Meter_Body", [M_BAKELITE, M_WHITE, M_INK], meter_build)
needle_mesh = mesh("Meter_Needle", [M_INK], lambda bm: add_box(
    bm, (0.003, 0.0015, 0.13), (0, -0.00075, 0.065)))
for i, (zc, ang) in enumerate(((1.42, -28), (0.98, 14), (0.54, 41)), start=1):
    base = (cx_of("Zone_Meters"), PLATE_F, zc)
    place(f"Meter_{i}", meter_mesh, base, mets)
    nd = place(f"Meter_{i}_Needle", needle_mesh,
               (base[0], PLATE_F - BEZ_D - FACE_D - 0.002, zc - 0.03), mets,
               rot=(0, math.radians(ang), 0))
    nd["angle_deg"] = ang

# ---------------------------------------------------------------- floor, lights, cameras
floor = mesh("Floor", [M_FLOOR], lambda bm: add_box(bm, (14, 14, 0.01), (0, 2, -0.005)))
place("Floor", floor, (0, 0, 0))
world = bpy.data.worlds.new("World")
world.color = (0.05, 0.05, 0.055)
scene.world = world
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.05, 0.05, 0.055, 1)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


for lname, loc, energy, size in (("Key", (-2.6, -3.6, 3.6), 1100, 3.0),
                                 ("Fill", (3.2, -3.0, 2.2), 350, 3.0),
                                 ("Top", (0, -1.0, 4.0), 250, 4.0)):
    ld = bpy.data.lights.new(lname, "AREA")
    ld.energy, ld.size = energy, size
    lo = place(lname, ld, loc)
    aim(lo, (0, 0, 1.0))

cams = {}
for cname, loc, target, lens in (("Cam_Front", (0, -6.1, 1.0), (0, 0, 1.0), 50),
                                 ("Cam_ThreeQuarter", (3.7, -4.3, 1.75), (0.1, 0, 0.95), 35)):
    cd = bpy.data.cameras.new(cname)
    cd.lens = lens
    co = place(cname, cd, loc)
    aim(co, target)
    cams[cname] = co

# ---------------------------------------------------------------- save + render
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, "mark1_cabinets.blend"))
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 96
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
for cname, fname in (("Cam_Front", "mark1_front.png"), ("Cam_ThreeQuarter", "mark1_three_quarter.png")):
    scene.camera = cams[cname]
    scene.render.filepath = os.path.join(OUT_DIR, fname)
    bpy.ops.render.render(write_still=True)
print("Done:", OUT_DIR)
