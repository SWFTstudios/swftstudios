"""Models for the homepage 3D scene (src/scene) and the page-transition blade.

Runs with Blender's Python package:  pip install bpy pillow
  python scripts/blender/build-scene.py            models/swft-scene.bin + images/scene/ao.webp
  python scripts/blender/build-scene.py --blend    also scripts/blender/swft-scene.blend, to open and edit
  python scripts/blender/build-scene.py --slash    also images/scene/slash.webp and slash-s.webp (Cycles, 180 degree shutter)

What makes them look real: every edge is rounded, the small parts are modelled
(keys, knurled rings, wire binding, wrapped grip), and the soft shadow in the
gaps (ambient occlusion) is path traced here once, so a phone only looks it up.
Fine grain (leather, brushed metal, paper) is drawn by src/scene/surfaces.js.

Materials named "face_x" get the before/after pictures from
scripts/blender/faces.html, "img_x" one picture for both.
The .bin is a small packed format read by src/scene/model.js: 16-bit positions,
normals and UVs, stored as differences and gzipped.
"""
import bpy, bmesh, gzip, json, math, os, random, sys
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ARGS = sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    return m


# The looks used on the page are set in src/scene/surfaces.js; these are for Blender
ALU = mat("alu", (0.50, 0.51, 0.53), 1, 0.34)
POLISH = mat("polish", (0.62, 0.63, 0.65), 1, 0.12)
BLACK = mat("black", (0.012, 0.012, 0.014), 0, 0.42)
KEYS = mat("img_keys", (0.02, 0.02, 0.022), 0, 0.5)
GLOSS = mat("gloss", (0.006, 0.006, 0.008), 0, 0.05)
LEATHER = mat("leather", (0.02, 0.019, 0.019), 0, 0.6)
BARREL = mat("barrel", (0.02, 0.02, 0.023), 0.6, 0.38)
LENS = mat("lens", (0.01, 0.012, 0.03), 0, 0.02)
PAPER = mat("paper", (0.86, 0.85, 0.82), 0, 0.8)
SIGNAL = mat("signal", (1.0, 0.1, 0.035), 0, 0.35)
STEEL = mat("steel", (0.92, 0.94, 0.97), 1, 0.12)
BLADE = mat("blade", (0.92, 0.94, 0.97), 1, 0.1)
WRAP = mat("wrap", (0.02, 0.02, 0.022), 0, 0.75)
SKIN = mat("skin", (0.72, 0.69, 0.62), 0, 0.5)
CITY = mat("city", (0.02, 0.03, 0.05), 0, 0.9)


def link(me, name, parent=None):
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o


def empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = link(None, name, parent); o.location = loc; o.rotation_euler = rot
    return o


def outline(w, h, r, segs):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(segs + 1):
            a = math.radians(a0 + 90 * i / segs); pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def finish(bm, name, material, loc, rot, parent, uv=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(42))
    me.materials.append(material); o = link(me, name, parent); o.location, o.rotation_euler = loc, rot
    if uv: # picture coordinates, looking straight at the front
        x, z, w, h = uv; lay = me.uv_layers.new(name="map").data
        for l in me.loops: c = me.vertices[l.vertex_index].co; lay[l.index].uv = ((c.x - x) / w + .5, (c.z - z) / h + .5)
    return o


def slab(name, w, h, d, r, material, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, bevel=0.012, segs=6, steps=3, uv=None, round_front=None):
    """Rounded rectangle in XZ (facing -Y), d thick, its edges rolled over in `steps`."""
    bm = bmesh.new(); bevel = min(bevel, d * 0.49, r * 0.95 if r else bevel); front = bevel if round_front is None else round_front
    rows = []
    def ring(y, inset): rows.append([bm.verts.new((x, y, z)) for x, z in outline(w - 2 * inset, h - 2 * inset, max(r - inset, 0.0005), segs)])
    if front:
        for i in range(steps + 1): a = math.pi / 2 * i / steps; ring(-d / 2 + front * (1 - math.cos(a)), front * (1 - math.sin(a)))
    else: ring(-d / 2, 0)
    if bevel:
        for i in range(steps + 1): a = math.pi / 2 * i / steps; ring(d / 2 - bevel * (1 - math.sin(a)), bevel * (1 - math.cos(a)))
    else: ring(d / 2, 0)
    n = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    o = finish(bm, name, material, loc, rot, parent, uv)
    m = o.modifiers.new("wn", "WEIGHTED_NORMAL"); m.keep_sharp = True; m.weight = 90
    return o


def lathe(name, profile, material, loc, parent, rot=(0, 0, 0), n=56, ribs=0, depth=0.0, squash=1.0, uv=None, cap=True):
    """Turn a profile of (radius, y) around the Y axis; ribs cut a knurl into it."""
    bm = bmesh.new(); rows = []
    for r, y in profile:
        row = []
        for k in range(n):
            a = 2 * math.pi * k / n; q = r - (depth if ribs and (k * ribs * 2 // n) % 2 and r > 0 else 0)
            row.append(bm.verts.new((q * math.cos(a), y, q * math.sin(a) * squash)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if cap: bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    return finish(bm, name, material, loc, rot, parent, uv)


def drum(name, r, y0, y1, material, loc, parent, b=0.01, **k):
    """A turned part with rounded rims, from y0 (front) to y1 (back)."""
    q = [(r - b, y0), (r - b * .3, y0 + b * .3), (r, y0 + b), (r, y1 - b), (r - b * .3, y1 - b * .3), (r - b, y1)]
    return lathe(name, q, material, loc, parent, **k)


def tube(name, path, r, material, parent, n=8, loc=(0, 0, 0), closed=False, flat=None):
    """Sweep a circle (or a flat band: flat=(width, thickness, outward axis)) along a path."""
    bm = bmesh.new(); rows = []; P = [Vector(p) for p in path]; N = len(P)
    for i, p in enumerate(P):
        t = (P[(i + 1) % N] - P[i - 1]) if closed else (P[min(i + 1, N - 1)] - P[max(i - 1, 0)]); t.normalize()
        if flat: out = Vector(flat[2](p)).normalized()
        else: out = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0))
        side = t.cross(out).normalized(); out = side.cross(t).normalized()
        if flat: w, h = flat[0] / 2, flat[1]; sec = [(-w, 0), (-w * .92, h * .7), (-w * .5, h), (w * .5, h), (w * .92, h * .7), (w, 0)]
        else: sec = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        rows.append([bm.verts.new(p + side * a + out * b) for a, b in sec])
    m = len(rows[0])
    for i in range(N if closed else N - 1):
        a, b = rows[i], rows[(i + 1) % N]
        for k in range(m): bm.faces.new((a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]))
    if not closed: bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    return finish(bm, name, material, loc, (0, 0, 0), parent)


def face(name, w, h, loc, parent, rot=(0, 0, 0), bend=None, material=None, r=0.0):
    """A picture with 0..1 UVs, facing -Y. bend(x, z) pushes it back, r rounds its corners."""
    bm = bmesh.new()
    if r: bm.faces.new([bm.verts.new((x, 0, z)) for x, z in outline(w, h, r, 8)])
    else:
        nx, nz = (14, 8) if bend else (1, 1)
        v = [[bm.verts.new((w * (i / nx - .5), bend(w * (i / nx - .5), h * (j / nz - .5)) if bend else 0, h * (j / nz - .5))) for i in range(nx + 1)] for j in range(nz + 1)]
        for j in range(nz):
            for i in range(nx): bm.faces.new((v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]))
    o = finish(bm, "face_" + name, material or mat("face_" + name, (0.8, 0.8, 0.8), 0, 0.4), loc, rot, parent, (0, 0, w, h))
    f = o.data.polygons[0]
    if f.normal.y > 0: o.data.flip_normals()
    return o


def sheet(name, w, h, t, material, parent, bend, loc=(0, 0, 0), nx=14, nz=8):
    """Paper: thin, and never quite flat."""
    bm = bmesh.new()
    def grid(off): return [[bm.verts.new((w * (i / nx - .5), bend(w * (i / nx - .5), h * (j / nz - .5)) + off, h * (j / nz - .5))) for i in range(nx + 1)] for j in range(nz + 1)]
    a, b = grid(0), grid(t)
    for j in range(nz):
        for i in range(nx):
            for g in (a, b): bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
    for j in range(nz):
        for i in (0, nx): bm.faces.new((a[j][i], a[j + 1][i], b[j + 1][i], b[j][i]))
    for i in range(nx):
        for j in (0, nz): bm.faces.new((a[j][i], a[j][i + 1], b[j][i + 1], b[j][i]))
    return finish(bm, name, material, loc, (0, 0, 0), parent)


# ---------- Laptop ----------
lap = empty("laptop")
slab("lap_lid", 3.3, 2.16, 0.05, 0.13, ALU, (0, 0.006, 1.14), parent=lap, bevel=0.022, segs=8)
slab("lap_glass", 3.255, 2.115, 0.008, 0.11, GLOSS, (0, -0.0225, 1.14), parent=lap, bevel=0.003, segs=8, steps=2)
face("laptop", 3.09, 1.93, (0, -0.0275, 1.155), lap, r=0.045)
drum("lap_eye", 0.014, -0.0015, 0.0, LENS, (0, -0.0265, 2.158), lap, b=0.0004, n=16)
tube("lap_hinge", [(x, 0.0, 0.045) for x in (-1.25, 1.25)], 0.036, BLACK, lap, n=14)
base = empty("lap_base", lap, (0, -0.05, 0.03), (math.radians(-81), 0, 0))
# The base is built standing up, then laid down in front of the screen
slab("lap_deck", 3.3, 2.16, 0.085, 0.13, ALU, (0, 0.0, -1.10), parent=base, bevel=0.03, segs=8, round_front=0.008)
KX, KZ, KW, KH = 0, -0.70, 2.78, 1.06 # where the keyboard picture lies
slab("lap_well", 2.80, 1.08, 0.003, 0.045, BLACK, (KX, -0.0430, KZ), parent=base, bevel=0, segs=4)
ROWS = [([1] * 14, .62), ([1] * 13 + [1.5], 1), ([1.5] + [1] * 13, 1), ([1.8] + [1] * 11 + [1.8], 1), ([2.35] + [1] * 10 + [2.35], 1), ([1, 1, 1, 1.25, 5.2, 1.25, 1, 1, 1, 1], 1)]
z = KZ + KH / 2 - .012; total = sum(h for _, h in ROWS); gap = .026
for ri, (keys, hh) in enumerate(ROWS):
    kh = (KH - .024) * hh / total; x = KX - KW / 2 + .012; unit = (KW - .024) / sum(keys)
    for ci, kw in enumerate(keys):
        w = unit * kw; o = slab(f"key{ri}_{ci}", w - gap, kh - gap, 0.026, 0.022, KEYS, (x + w / 2, -0.052, z - kh / 2), parent=base, bevel=0.006, segs=3, steps=2, round_front=0.006)
        lay = o.data.uv_layers.new(name="map").data
        for l in o.data.loops:
            c = o.data.vertices[l.vertex_index].co; lay[l.index].uv = ((c.x + o.location.x - KX) / KW + .5, (c.z + o.location.z - KZ) / KH + .5)
        x += w
    z -= kh
slab("lap_pad_gap", 1.35, 0.80, 0.0015, 0.055, BLACK, (0, -0.0428, -1.70), parent=base, bevel=0)
slab("lap_pad", 1.335, 0.785, 0.003, 0.05, ALU, (0, -0.0432, -1.70), parent=base, bevel=0.0012, steps=1)
slab("lap_notch", 0.5, 0.05, 0.004, 0.024, BLACK, (0, -0.0415, -2.166), parent=base, bevel=0)
for i, (w, y) in enumerate(((.13, -.45), (.13, -.65), (.07, -.85))): slab("lap_port", w, .032, .004, .015, BLACK, (-1.6505, 0, y), (0, math.pi / 2, math.pi / 2), base, bevel=0)

# ---------- Phone ----------
ph = empty("phone")
slab("ph_rail", 1.02, 2.1, 0.112, 0.175, POLISH, parent=ph, bevel=0.022, segs=12)
slab("ph_glass", 1.000, 2.080, 0.016, 0.165, GLOSS, (0, -0.0545, 0), parent=ph, bevel=0.007, segs=12)
slab("ph_back", 1.000, 2.080, 0.016, 0.165, GLOSS, (0, 0.0545, 0), parent=ph, bevel=0.007, segs=12)
face("phone", 0.945, 2.025, (0, -0.0630, 0), ph, r=0.14)
slab("ph_isle", 0.25, 0.07, 0.001, 0.0349, BLACK, (0, -0.0633, 0.915), parent=ph, bevel=0, segs=8)
drum("ph_eye", 0.021, -0.0005, 0, LENS, (0.075, -0.0638, 0.915), ph, b=0.0001, n=20)
slab("ph_plate", 0.46, 0.46, 0.03, 0.12, GLOSS, (0.23, 0.074, 0.765), parent=ph, bevel=0.012, segs=8)
for x, y in ((0.13, 0.865), (0.13, 0.665), (0.33, 0.765)):
    lathe("ph_ring", [(0.082, 0.0), (0.082, 0.028), (0.077, 0.033), (0.066, 0.033), (0.062, 0.024)], POLISH, (x, 0.088, y), ph, n=32)
    lathe("ph_lens", [(0.063, 0.0), (0.05, 0.004), (0.028, 0.007), (0.004, 0.008)], LENS, (x, 0.112, y), ph, n=28)
for z, h in ((0.42, .20), (0.16, .20), (0.66, .10)): slab("ph_btn", 0.045, h, 0.02, 0.022, POLISH, (-0.514, 0, z), (0, 0, math.pi / 2), ph, bevel=0.006, segs=4)
slab("ph_btn", 0.045, .32, 0.02, 0.022, POLISH, (0.514, 0, .34), (0, 0, math.pi / 2), ph, bevel=0.006, segs=4)
for z in (0.72, -0.72): # antenna lines
    for sx in (-1, 1): slab("ph_line", 0.092, 0.012, 0.002, 0.0005, BLACK, (sx * 0.5102, 0, z), (0, 0, math.pi / 2), ph, bevel=0, segs=1)

# ---------- Three photo prints, each with its own curl ----------
CURL = [lambda x, z: -.075 * (x / .68) ** 2 + .02 * (z / .56) * (x / .68), lambda x, z: -.05 * ((x + z * .4) / .75) ** 2, lambda x, z: -.07 * (x / .68) ** 2 - .025 * max(0, z / .56) ** 2]
for i in range(3):
    pr = empty(f"print{i + 1}")
    sheet(f"pr_body{i}", 1.36, 1.12, 0.012, PAPER, pr, CURL[i])
    face(f"print{i + 1}", 1.24, 0.827, (0, -0.0022, 0.085), pr, bend=lambda x, z, f=CURL[i]: f(x, z + .085))

# ---------- Review card and calendar ----------
card = empty("card"); cc = lambda x, z: -.035 * (x / .95) ** 2 + .012 * (z / .53)
sheet("card_body", 1.9, 1.06, 0.03, PAPER, card, cc)
face("card", 1.84, 0.972, (0, -0.002, 0), card, bend=cc)

cal = empty("calendar")
for i in range(5): # a pad of pages, the front ones a little lifted
    lift = lambda x, z, i=i: -.010 * (4 - i) * ((.66 - z) / 1.4) ** 2 - .006 * (4 - i)
    sheet(f"cal_page{i}", 1.5 - .004 * i, 1.46 - .006 * i, 0.004, PAPER, cal, lift, (0, 0, -.02), 4, 10)
slab("cal_back", 1.52, 1.5, 0.02, 0.02, BLACK, (0, 0.016, -.02), parent=cal, bevel=0.004, segs=3)
top = lambda x, z: -.034
sheet("cal_head", 1.496, 0.17, 0.003, SIGNAL, cal, top, (0, 0, .625), 1, 1)
face("calendar", 1.40, 1.218, (0, -0.0345, -0.09), cal, bend=lambda x, z: -.010 * 4 * ((.77 - z) / 1.4) ** 2 + .006)
for i in range(20): # twin loops of wire through punched holes
    x = -.69 + i * 1.38 / 19
    for dx in (-.009, .009):
        tube("cal_wire", [(x + dx, -.004 + .048 * math.cos(a), .700 + .056 * math.sin(a)) for a in [2 * math.pi * k / 14 for k in range(14)]], 0.0055, STEEL, cal, n=6, closed=True)
    slab("cal_hole", .034, .026, .001, .006, BLACK, (x, -.0352, .662), parent=cal, bevel=0, segs=2)

# ---------- Camera: the content side of the studio ----------
cam = empty("camera")
slab("cam_body", 1.7, 0.70, 0.54, 0.13, LEATHER, (0, 0, -.06), parent=cam, bevel=0.05, segs=8, steps=4)
slab("cam_base", 1.71, 0.12, 0.55, 0.05, BARREL, (0, 0, -.45), parent=cam, bevel=0.03, segs=5)
slab("cam_top", 1.71, 0.17, 0.55, 0.06, BARREL, (0, 0, .37), parent=cam, bevel=0.035, segs=5, steps=4)
slab("cam_line", 1.712, 0.016, 0.552, 0.004, SIGNAL, (0, 0, .287), parent=cam, bevel=0.002, segs=1, steps=1)
# The hump over the viewfinder: three shells, so its shoulders slope
for w, h, d, y in ((.66, .12, .50, .47), (.56, .12, .47, .55), (.44, .10, .42, .615)): slab("cam_hump", w, h, d, .045, BARREL, (.1, 0, y), parent=cam, bevel=.035, segs=5, steps=4)
slab("cam_shoe", .22, .26, .018, .01, POLISH, (.1, .03, .672), (-math.pi / 2, 0, 0), cam, bevel=.004, segs=2, steps=1)
for sx in (-1, 1): slab("cam_shoe", .035, .26, .03, .006, POLISH, (.1 + sx * .1, .03, .686), (-math.pi / 2, 0, 0), cam, bevel=.004, segs=2, steps=1)
slab("cam_grip", .34, .82, .30, .15, LEATHER, (-.68, -.29, -.05), parent=cam, bevel=.11, segs=8, steps=6)
LX, LZ = .14, -.05
lens = empty("lens_root", cam, (LX, 0, LZ))
Z0 = (0, 0, 0)
drum("cam_mount", .47, -.33, -.24, POLISH, Z0, lens, b=.008, n=72)
drum("cam_barrel1", .435, -.46, -.32, BARREL, Z0, lens, b=.01, n=72)
drum("cam_iris", .455, -.55, -.455, BARREL, Z0, lens, b=.008, n=120, ribs=30, depth=.012)
drum("cam_barrel2", .43, -.63, -.54, BARREL, Z0, lens, b=.008, n=72)
drum("cam_focus", .47, -.86, -.62, BARREL, Z0, lens, b=.012, n=180, ribs=60, depth=.016, cap=False)
drum("cam_accent", .452, -.895, -.858, SIGNAL, Z0, lens, b=.006, n=72, cap=False) # open, so you look into the barrel
lathe("cam_front", [(.455, -.89), (.462, -.90), (.462, -1.0), (.455, -1.01), (.43, -1.01), (.424, -1.0), (.42, -.965)], BARREL, Z0, lens, n=72, cap=False)
lathe("cam_name", [(.42, -.965), (.318, -.93)], mat("img_lensring", (.02, .02, .02), 0, .4), Z0, lens, n=72, uv=(0, 0, .86, .86), cap=False)
for i, (r0, r1, y0, y1) in enumerate(((.318, .30, -.93, -.90), (.30, .285, -.90, -.86), (.285, .25, -.86, -.80), (.25, .20, -.80, -.72))): lathe("cam_baffle", [(r0, y0), (r1, y0 + .004), (r1, y1)], BLACK, Z0, lens, n=56, cap=False)
lathe("cam_pupil", [(.2, -.72), (.12, -.70), (.115, -.60)], BLACK, Z0, lens, n=9)
def dome(r, y, bulge, n=6): return [(max(r * math.cos(math.pi / 2 * k / n), .002), y - bulge * math.sin(math.pi / 2 * k / n)) for k in range(n + 1)]
lathe("cam_glass_in", dome(.21, -.74, .03), LENS, Z0, lens, n=48)
lathe("cam_glass", dome(.316, -.905, .075, 9), LENS, Z0, lens, n=64)
# Dials and buttons
up = (-math.pi / 2, 0, 0)
drum("cam_btn_ring", .098, -.03, .02, BARREL, (-.68, -.17, .465), cam, b=.006, rot=up, n=36)
lathe("cam_btn", [(.066, .0), (.066, -.018), (.058, -.026), (.03, -.023), (.004, -.021)], POLISH, (-.68, -.17, .49), cam, rot=up, n=32)
for x, y, r, h, m2 in ((.60, .02, .135, .10, BARREL), (-.36, .07, .105, .075, BARREL)):
    drum("cam_dial", r, -h, 0, m2, (x, y, .455), cam, b=.008, rot=up, n=144, ribs=36, depth=.008)
    drum("cam_dial_top", r - .018, -.006, 0, BLACK, (x, y, .455 + h), cam, b=.003, rot=up, n=40)
slab("cam_dial_mark", .012, .06, .003, .004, PAPER, (.60, -.045, .565), (-math.pi / 2, 0, 0), cam, bevel=0, segs=1)
for sx in (-1, 1):
    drum("cam_lug", .034, -.05, 0, POLISH, (sx * .86, 0, .33), cam, b=.006, rot=(0, 0, sx * math.pi / 2), n=20)
    tube("cam_ring", [(sx * .905, .055 * math.cos(a), .30 + .062 * math.sin(a)) for a in [2 * math.pi * k / 24 for k in range(24)]], .009, POLISH, cam, n=8, closed=True)
drum("cam_lamp", .03, -.004, 0, LENS, (-.38, -.272, .36), cam, b=.001, n=20)
drum("cam_release", .055, -.03, 0, BARREL, (.70, -.27, -.18), cam, b=.008, n=28)
face("swft", .30, .10, (.1, -.2508, .475), cam, material=mat("img_badge", (.9, .9, .9), 0, .4))


# ---------- The sword ----------
def sword():
    root = empty("sword")
    # Blade runs along +X, edge down. Cross-section: spine, ridge, edge.
    L, n = 9.2, 72; bm = bmesh.new(); rings = []; V = [0, .06, .36, .78, 1, .78, .36, .06]
    for i in range(n + 1):
        t = i / n; x = L * t
        curve = 0.62 * t * t                           # the sori: a gentle upward bend
        tip = max(0.0, (t - 0.94) / 0.06)
        h = (0.40 - 0.10 * t) * (1 - tip ** 1.5); th = (0.075 - 0.025 * t) * (1 - 0.9 * tip)
        upz = curve + h * 0.5 * (1 + tip * 0.6); lo = upz - h; ridge = upz - h * 0.36
        sec = [(upz + 0.014, 0), (upz, th * 0.8), (ridge, th), (lo + h * 0.16, th * 0.34), (lo, 0), (lo + h * 0.16, -th * 0.34), (ridge, -th), (upz, -th * 0.8)]
        rings.append([bm.verts.new((x, y, z)) for z, y in sec])
    lay = bm.loops.layers.uv.new("map")
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(8):
            f = bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k])); q = (k + 1) % 8
            for l, uv in zip(f.loops, ((i / n, 1 - V[k]), (i / n, 1 - V[q]), ((i + 1) / n, 1 - V[q]), ((i + 1) / n, 1 - V[k]))): l[lay].uv = uv
    bm.faces.new(rings[0])
    finish(bm, "blade", BLADE, (0, 0, 0), (0, 0, 0), root)
    side = (0, 0, math.pi / 2) # turned parts, laid along the blade
    # Guard: four soft lobes with a raised rim
    n2 = 64; bm = bmesh.new(); rows = []
    for x, k in ((-.055, .93), (-.07, .97), (-.07, 1.0), (-.03, 1.0), (-.03, .97), (-.045, .93)):
        rows.append([bm.verts.new((x, (r := k * (.47 + .035 * math.cos(4 * a))) * math.cos(a) * .92, r * math.sin(a))) for a in [2 * math.pi * j / n2 for j in range(n2)]])
    for a, b in zip(rows, rows[1:]):
        for k in range(n2): bm.faces.new((a[k], a[(k + 1) % n2], b[(k + 1) % n2], b[k]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1]); finish(bm, "guard", mat("iron", (.05, .05, .055), 1, .45), (0, 0, 0), (0, 0, 0), root)
    slab("collar", .30, .47, .20, .05, SIGNAL, (.12, 0, .005), (0, 0, 0), root, bevel=.03, segs=4)
    E = .74 # the grip is an oval
    lathe("handle", [(.17, .10), (.175, .4), (.165, 1.3), (.175, 2.2), (.172, 2.55)], SKIN, (0, 0, 0), root, rot=side, n=28)
    for s in (0, math.pi):                             # flat cord, crossing over itself
        for d in (-1, 1):
            path = [(-.12 - 2.42 * k / 230, (.176 + (.010 if (math.floor(k / 230 * 13 + (0 if d > 0 else .5)) % 2) else 0)) * math.cos(s + d * math.pi * 6.5 * k / 230), (.176 + .004) * math.sin(s + d * math.pi * 6.5 * k / 230)) for k in range(231)]
            tube("cord", path, 0, WRAP, root, flat=(.105, .026, lambda p: (0, p.y, p.z)))
    lathe("ferrule", [(.17, .08), (.205, .09), (.205, .17), (.18, .18)], mat("iron", (.05, .05, .055), 1, .45), (0, 0, 0), root, rot=side, n=36)
    lathe("pommel", [(.18, 2.50), (.208, 2.52), (.21, 2.66), (.19, 2.72), (.12, 2.75), (.01, 2.755)], mat("iron", (.05, .05, .055), 1, .45), (0, 0, 0), root, rot=side, n=36)
    return root


sw = sword()

# ---------- Lower Manhattan, seen from across the Hudson ----------
random.seed(11)
bm = bmesh.new()


def tower(x, w, h, d=1.0, y=0.0, top=1.0):
    v = []
    for z, k in ((-0.6, 1.0), (h, top)):
        v.append([bm.verts.new((x + sx * w / 2 * k, y + sy * d / 2 * k, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for i in range(4):
        bm.faces.new((v[0][i], v[0][(i + 1) % 4], v[1][(i + 1) % 4], v[1][i]))
    bm.faces.new(v[1])


for row, (y, base_h) in enumerate(((3.0, 4.2), (0.0, 2.6))):
    x = -46.0
    while x < 46:
        w = random.uniform(0.9, 2.3)
        near = math.exp(-((x - 5) / 14) ** 2) * 6.0 + math.exp(-((x + 25) / 9) ** 2) * 2.4
        h = base_h * random.uniform(0.45, 1.1) + near * random.uniform(0.35, 1.0)
        tower(x, w, h, 1.6, y)
        if random.random() < 0.3:
            tower(x, w * 0.55, h + random.uniform(0.4, 1.2), 0.9, y)
        x += w + random.uniform(0.0, 0.5)
# One World Trade: a square base that turns 45 degrees by the roof, and a spire
b0 = [bm.verts.new((8 + sx * 1.35, -1.6 + sy * 1.35, 1.6)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
b1 = [bm.verts.new((8 + sx * 1.35, -1.6 + sy * 1.35, 14.6)) for sx, sy in ((0, -1), (1, 0), (0, 1), (-1, 0))]
for i in range(4):
    bm.faces.new((b0[i], b0[(i + 1) % 4], b1[i])); bm.faces.new((b1[i], b0[(i + 1) % 4], b1[(i + 1) % 4]))
bm.faces.new(b1)
tower(8, 2.7, 1.6, 2.7, -1.6)
tower(8, 0.16, 19.4, 0.16, -1.6, 0.2)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new("skyline"); bm.to_mesh(me); bm.free(); me.materials.append(CITY)
link(me, "skyline")


# ---------- Export ----------
def rows_of(o):
    """One row per triangle corner: position, normal, soft-shadow UV, picture UV, grain side."""
    me = o.data; me.calc_loop_triangles(); T = len(me.loop_triangles); nl = len(me.loops)
    lp = np.empty(T * 3, np.int32); me.loop_triangles.foreach_get("loops", lp)
    vi = np.empty(nl, np.int32); me.loops.foreach_get("vertex_index", vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)[vi][lp]
    no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get("vector", no); no = no.reshape(-1, 3)[lp]
    def uv(name):
        if name not in me.uv_layers: return None
        a = np.empty(nl * 2, np.float32); me.uv_layers[name].uv.foreach_get("vector", a); return a.reshape(-1, 2)[lp]
    # Blender is Z up, the page is Y up
    flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    co, no = flip(co), flip(no); t = co.reshape(-1, 3, 3); fn = np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]))
    return co, no, uv("ao"), uv("map"), np.repeat(fn.argmax(1), 3)


def pack(objs, path):
    head, blobs = [], []
    def split(a): # low bytes, then high bytes: gzip likes it
        a = a.astype(np.uint16); blobs.append((a & 255).astype(np.uint8).tobytes()); blobs.append((a >> 8).astype(np.uint8).tobytes())
    delta = lambda q: np.diff(q.astype(np.int64), axis=0, prepend=0)
    zig = lambda d: np.where(d >= 0, d * 2, -d * 2 - 1) & 0xffff
    for group, name, o in objs:
        co, no, ao, mp, side = rows_of(o); lo = co.min(0); size = float((co.max(0) - lo).max()) or 1
        s = np.abs(no).sum(1, keepdims=True); p = no / np.maximum(s, 1e-9); xy = p[:, :2].copy(); neg = p[:, 2] < 0 # octahedral normals
        xy[neg] = (1 - np.abs(p[neg][:, 1::-1])) * np.where(p[neg][:, :2] >= 0, 1, -1)
        cols = [np.round((co - lo) / size * 16383), np.round((xy * .5 + .5) * 4095)]
        if ao is not None: cols.append(np.round(np.clip(ao, 0, 1) * 4095))
        if mp is not None: cols.append(np.round(np.clip(mp, 0, 1) * 8191))
        else: cols.append(side[:, None])
        rows = np.concatenate(cols, 1).astype(np.int64)
        _, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); idx = rank[inv]; V = rows[first[order]]
        keep = (idx.reshape(-1, 3)[:, [0, 1, 2]] != idx.reshape(-1, 3)[:, [1, 2, 0]]).all(1); idx = idx.reshape(-1, 3)[keep].reshape(-1)
        for c in range(V.shape[1]): split(zig(delta(V[:, c])))
        hi = np.maximum.accumulate(np.concatenate([[-1], idx]))[:-1] + 1; split(hi - idx)
        head.append({"g": group, "m": name, "v": len(V), "i": len(idx), "lo": [round(float(x), 5) for x in lo], "s": round(size, 6), "ao": ao is not None, "uv": mp is not None})
    h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
    raw = np.uint32(len(h)).tobytes() + h + b"".join(blobs)
    with open(path, "wb") as f: f.write(gzip.compress(raw, 9, mtime=0))
    print("model", os.path.getsize(path) // 1024, "KB,", sum(x["v"] for x in head), "vertices,", sum(x["i"] for x in head) // 3, "triangles")


def export():
    dg = bpy.context.evaluated_depsgraph_get(); objs = []
    roots = [o for o in scene.objects if o.type == "EMPTY" and not o.parent]
    for root in roots:
        buckets = {}
        def walk(o):
            for c in o.children:
                if c.type == "MESH": buckets.setdefault(c.data.materials[0].name, []).append(c)
                walk(c)
        walk(root)
        for mname, parts in buckets.items():
            made = []
            for o in parts:
                me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(root.matrix_world.inverted() @ o.matrix_world)
                q = bpy.data.objects.new("part", me); scene.collection.objects.link(q); made.append(q)
            with bpy.context.temp_override(active_object=made[0], object=made[0], selected_objects=made, selected_editable_objects=made): bpy.ops.object.join()
            made[0].name = root.name + "." + mname; objs.append((root.name, mname, made[0]))
        root.name += "_src"
    bake([o for o in objs if o[0] != "sword"])
    objs.append(("skyline", "city", bpy.data.objects["skyline"]))
    pack(objs, os.path.join(ROOT, "models", "swft-scene.bin"))
    return [o for _, _, o in objs]


def bake(objs, size=1024):
    """Soft shadow in the gaps, path traced once for each object on its own."""
    groups = sorted({g for g, _, _ in objs}); flat = [o for _, m, o in objs if not m.startswith("face_") and m != "img_badge"]
    for o in scene.objects: o.hide_render = True
    for g, _, o in objs: o.hide_render = False; o.location.x = groups.index(g) * 60
    img = bpy.data.images.new("ao", size, size, float_buffer=True); img.colorspace_settings.name = "Non-Color"; img.generated_color = (1, 1, 1, 1)
    bpy.ops.object.select_all(action="DESELECT")
    for o in flat:
        lay = o.data.uv_layers.get("ao") or o.data.uv_layers.new(name="ao"); o.data.uv_layers.active = lay; lay.active_render = True
        o.select_set(True); nt = o.data.materials[0].node_tree
        node = nt.nodes.get("ao") or nt.nodes.new("ShaderNodeTexImage"); node.name = "ao"; node.image = img; nt.nodes.active = node
    bpy.context.view_layer.objects.active = flat[0]
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0012, area_weight=0.6, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    w = scene.world or bpy.data.worlds.new("w"); scene.world = w; w.light_settings.distance = 0.55
    scene.render.engine = "CYCLES"; scene.cycles.samples = 96; scene.render.bake.margin = 5
    bpy.ops.object.bake(type="AO", margin=5, use_clear=False)
    from PIL import Image, ImageFilter
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); a = np.clip(a.reshape(size, size, 4)[::-1, :, 0], 0, 1)
    im = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)); p = os.path.join(ROOT, "images", "scene", "ao.webp"); im.save(p, quality=62, method=6)
    print("ao", os.path.getsize(p) // 1024, "KB")
    for _, _, o in objs: o.location.x = 0


def slash():
    """The transition: the sword crosses the frame in 12 frames, filmed with a
    180 degree shutter, so the blur is real. Saved as one tall sprite sheet."""
    import tempfile
    scene.render.engine = "CYCLES"
    c = scene.cycles
    c.samples = 96; c.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.render.film_transparent = True
    scene.render.fps = 24
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.5             # 180 of 360 degrees
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
    # A sky with bright and dark bands, so the steel has something to reflect
    nt = world.node_tree; bg = nt.nodes["Background"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); ramp = nt.nodes.new("ShaderNodeValToRGB")
    mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1
    nt.links.new(tc.outputs["Generated"], sep.inputs[0]); nt.links.new(sep.outputs[2], mr.inputs[0]); nt.links.new(mr.outputs[0], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
    els = ramp.color_ramp.elements
    els[0].position = 0.0; els[0].color = (0.02, 0.05, 0.12, 1); els[1].position = 1.0; els[1].color = (0.25, 0.45, 0.8, 1)
    for ps, col in ((0.38, (0.03, 0.08, 0.2, 1)), (0.49, (1, 1, 1, 1)), (0.56, (0.95, 0.98, 1, 1)), (0.66, (0.06, 0.14, 0.32, 1)), (0.82, (0.8, 0.9, 1, 1))):
        e = els.new(ps); e.color = col
    bg.inputs[1].default_value = 1.6
    cd = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cd); scene.collection.objects.link(co)
    co.location = (0, -14, 0); co.rotation_euler = (math.pi / 2, 0, 0); cd.lens = 32
    scene.camera = co
    for loc, e, s in (((-5, -7, 7), 1800, 5), ((7, -5, -4), 900, 3), ((0, 6, 5), 1400, 6)):
        ld = bpy.data.lights.new("l", "AREA"); ld.energy = e; ld.size = s
        lo = bpy.data.objects.new("l", ld); lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); scene.collection.objects.link(lo)
    root = bpy.data.objects.get("sword_src") or sw
    for o in scene.objects:
        if o.type in ("MESH", "EMPTY"):
            p = o
            while p.parent: p = p.parent
            o.hide_render = p is not root
    n = 12
    # From lower left to upper right, along the same line as the page cut
    dirv = Vector((math.cos(math.radians(22)), 0, math.sin(math.radians(22))))
    for f in range(-1, n + 2):
        t = f / (n - 1)
        # The tip draws the line; the hand leads low, then the blade whips through
        e = t * t * (3 - 2 * t) if 0 <= t <= 1 else t
        turn = math.radians(22) + (2.35 + (0.55 - 2.35) * e)
        tip = dirv * (-11.5 + 24 * t)
        root.scale = (0.95,) * 3; root.rotation_mode = "XYZ"
        root.location = tip - Vector((math.cos(turn), 0, math.sin(turn))) * 9.2 * 0.95
        root.rotation_euler = (math.radians(-20 + 48 * t), -turn, 0)
        root.keyframe_insert("location", frame=f + 1); root.keyframe_insert("rotation_euler", frame=f + 1)
    drop = mat("drop", (0.75, 0.88, 1.0), 0.0, 0.03)
    random.seed(4)
    for i in range(110):                               # water thrown off the cut
        t0 = random.uniform(0.1, 0.9)
        e = t0 * t0 * (3 - 2 * t0)
        start = dirv * (-14 + 28 * e)
        side = random.choice((-1, 1))
        vel = Vector((random.uniform(-0.05, 0.6), random.uniform(-0.5, 0.2), side * random.uniform(0.2, 1.0)))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=random.uniform(0.025, 0.11) ** 1.0)
        o = bpy.context.object; o.data.materials.append(drop)
        f0 = 1 + t0 * (n - 1)
        for f in range(0, n + 2):
            a = f - f0
            o.location = start + vel * max(a, 0) + Vector((0, 0, -0.045 * max(a, 0) ** 2))
            k = 1.0 if a > 0 else 0.0
            o.scale = (k, k, k)
            o.keyframe_insert("location", frame=f); o.keyframe_insert("scale", frame=f)
    tmp = tempfile.mkdtemp()
    for f in range(1, n + 1):
        scene.frame_set(f); scene.render.filepath = os.path.join(tmp, f"{f:02d}.png"); bpy.ops.render.render(write_still=True)
    try:
        from PIL import Image
        sheet = Image.new("RGBA", (960 * 3, 540 * 4))
        for i in range(n):
            sheet.paste(Image.open(os.path.join(tmp, f"{i + 1:02d}.png")), ((i % 3) * 960, (i // 3) * 540))
        os.makedirs(os.path.join(ROOT, "images", "scene"), exist_ok=True)
        p = os.path.join(ROOT, "images", "scene", "slash.webp"); sheet.save(p, quality=72, method=6)
        print("slash", os.path.getsize(p) // 1024, "KB")
        sheet.resize((1440, 1080), Image.LANCZOS).save(p.replace("slash", "slash-s"), quality=62, method=6)
    except ImportError:
        print("Pillow is not installed; frames are in", tmp)


for x in ("models",): os.makedirs(os.path.join(ROOT, x), exist_ok=True)
made = export()
if "--blend" in ARGS:
    for o in made:
        if o.name != "skyline": bpy.data.objects.remove(o)
    for o in scene.objects: o.hide_render = False
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "scripts", "blender", "swft-scene.blend"), compress=True); made = []
if "--slash" in ARGS:
    for o in made: o.hide_render = True
    slash()
