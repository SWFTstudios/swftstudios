"""Models for the homepage 3D scene (src/scene) and the page-transition blade.

Runs in Blender 5 (Scripting tab, or `blender -b -P scripts/blender/build-scene.py`)
or with Blender's Python package: `pip install bpy && python scripts/blender/build-scene.py`

  models/swft-scene.glb      laptop, phone, prints, card, calendar, camera, sword, skyline
  scripts/blender/swft-scene.blend  the same scene, to open and edit (with --blend)
  images/scene/slash.webp    the transition sword, with --slash (Cycles, 180 degree shutter)

Materials whose name starts with "face_" are blank here; src/scene puts the
before/after pictures from scripts/blender/faces.html on them.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ARGS = sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, color, metal=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1
    return m


SHELL = mat("shell", (0.55, 0.56, 0.58), 0.85, 0.32)
DARK = mat("dark", (0.025, 0.026, 0.03), 0.2, 0.42)
PAPER = mat("paper", (0.86, 0.85, 0.82), 0.0, 0.8)
SIGNAL = mat("signal", (1.0, 0.1, 0.035), 0.0, 0.45)
GLASS = mat("lens", (0.01, 0.015, 0.04), 0.4, 0.05)
STEEL = mat("steel", (0.92, 0.94, 0.97), 1.0, 0.12)
WRAP = mat("wrap", (0.02, 0.02, 0.022), 0.0, 0.7)
CITY = mat("city", (0.02, 0.03, 0.05), 0.0, 0.9)


def link(me, name, parent=None):
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def empty(name):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    return o


def slab(name, w, h, d, r, material, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, bevel=0.012, segs=6):
    """Rounded rectangle in XZ (facing -Y), d thick, with a soft bevelled edge."""
    bm = bmesh.new()
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(segs + 1):
            a = math.radians(a0 + 90 * i / segs)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    front = [bm.verts.new((x, -d / 2, z)) for x, z in pts]
    f = bm.faces.new(front)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, d, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    rim = [e for e in bm.edges if len({round(v.co.y, 5) for v in e.verts}) == 1]
    if bevel:
        bmesh.ops.bevel(bm, geom=rim, offset=min(bevel, d * 0.45), segments=2, affect="EDGES", profile=0.6)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    o = link(me, name, parent)
    o.location, o.rotation_euler = loc, rot
    m = o.modifiers.new("wn", "WEIGHTED_NORMAL"); m.keep_sharp = False
    return o


def face(name, w, h, loc, parent, rot=(0, 0, 0)):
    """A flat picture plane with 0..1 UVs, facing -Y."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new().data
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv[i].uv = c
    me.materials.append(mat("face_" + name, (0.8, 0.8, 0.8), 0, 0.4))
    o = link(me, "face_" + name, parent)
    o.location, o.rotation_euler = loc, rot
    return o


def cylinder(name, r, depth, material, loc, parent, rot=(math.pi / 2, 0, 0), verts=40, bevel=0.015):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5]
    if bevel:
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=2, affect="EDGES", profile=0.6)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = len(p.vertices) <= 4
    me.materials.append(material)
    o = link(me, name, parent)
    o.location, o.rotation_euler = loc, rot
    return o


# ---------- Laptop ----------
lap = empty("laptop")
slab("lap_lid", 3.3, 2.16, 0.07, 0.12, SHELL, (0, 0, 1.13), parent=lap)
slab("lap_bezel", 3.22, 2.08, 0.012, 0.09, DARK, (0, -0.037, 1.13), parent=lap, bevel=0)
face("laptop", 3.04, 1.9, (0, -0.0445, 1.13), lap)
base = empty("lap_base"); base.parent = lap; base.rotation_euler = (math.radians(100), 0, 0); base.location = (0, -0.02, 0.03)
# Base is built standing up, then laid down in front of the screen
slab("lap_deck", 3.3, 2.1, 0.09, 0.12, SHELL, (0, 0, -1.07), parent=base)
slab("lap_keys", 2.86, 0.92, 0.012, 0.05, DARK, (0, -0.047, -0.72), parent=base, bevel=0)
for r in range(4):
    for c in range(12):
        slab(f"key_{r}_{c}", 0.2, 0.18, 0.02, 0.03, DARK, (-1.29 + c * 0.2345, -0.06, -0.39 - r * 0.22), parent=base, bevel=0, segs=1)
slab("lap_pad", 1.1, 0.6, 0.008, 0.05, SHELL, (0, -0.048, -1.62), parent=base, bevel=0)

# ---------- Phone ----------
ph = empty("phone")
slab("ph_body", 1.02, 2.1, 0.11, 0.16, SHELL, (0, 0, 0), parent=ph, bevel=0.03)
slab("ph_glass", 0.98, 2.06, 0.01, 0.145, DARK, (0, -0.056, 0), parent=ph, bevel=0)
face("phone", 0.92, 1.98, (0, -0.0625, 0), ph)
slab("ph_isle", 0.24, 0.065, 0.006, 0.032, DARK, (0, -0.066, 0.9), parent=ph, bevel=0)
slab("ph_cam", 0.42, 0.42, 0.04, 0.1, SHELL, (0.22, 0.07, 0.76), parent=ph)
for x, z in ((0.13, 0.85), (0.31, 0.67)):
    cylinder("ph_lens", 0.075, 0.03, GLASS, (x, 0.1, z), ph, bevel=0.006, verts=20)

# ---------- Three photo prints ----------
for i in range(3):
    pr = empty(f"print{i + 1}")
    slab(f"pr_body{i}", 1.36, 1.12, 0.035, 0.03, PAPER, parent=pr, bevel=0.008, segs=2)
    face(f"print{i + 1}", 1.2, 0.8, (0, -0.0195, 0.08), pr)

# ---------- Review card and calendar ----------
card = empty("card")
slab("card_body", 1.9, 1.06, 0.06, 0.07, PAPER, parent=card)
face("card", 1.78, 0.94, (0, -0.0315, 0), card)
cal = empty("calendar")
slab("cal_body", 1.5, 1.5, 0.1, 0.08, PAPER, parent=cal)
slab("cal_top", 1.5, 0.16, 0.12, 0.05, SIGNAL, (0, 0, 0.7), parent=cal, segs=3)
face("calendar", 1.38, 1.2, (0, -0.0515, -0.05), cal)

# ---------- Camera: the content side of the studio ----------
cam = empty("camera")
slab("cam_body", 1.7, 1.02, 0.62, 0.14, DARK, parent=cam, bevel=0.05)
slab("cam_hump", 0.62, 0.3, 0.44, 0.1, DARK, (0, 0, 0.58), parent=cam, bevel=0.04)
slab("cam_grip", 0.36, 0.98, 0.3, 0.12, DARK, (-0.68, -0.28, -0.01), parent=cam, bevel=0.06)
slab("cam_strip", 1.72, 0.06, 0.63, 0.02, SIGNAL, (0, 0, 0.3), parent=cam, bevel=0, segs=2)
cylinder("cam_barrel", 0.44, 0.62, DARK, (0.12, -0.6, -0.04), cam)
cylinder("cam_ring", 0.455, 0.09, SHELL, (0.12, -0.52, -0.04), cam)
cylinder("cam_hood", 0.48, 0.16, DARK, (0.12, -0.88, -0.04), cam)
cylinder("cam_glass", 0.36, 0.03, GLASS, (0.12, -0.955, -0.04), cam, bevel=0.01)
cylinder("cam_shutter", 0.09, 0.08, SHELL, (-0.62, -0.18, 0.54), cam, rot=(0, 0, 0), verts=20)


# ---------- The sword ----------
def sword():
    root = empty("sword")
    # Blade runs along +X, edge down. Cross-section: spine, ridge, edge.
    L, n = 9.2, 56
    bm = bmesh.new(); rings = []
    for i in range(n + 1):
        t = i / n
        x = L * t
        curve = 0.62 * t * t                           # the sori: a gentle upward bend
        tip = max(0.0, (t - 0.94) / 0.06)
        h = (0.40 - 0.10 * t) * (1 - tip ** 1.5)       # height tapers, then the point
        th = (0.075 - 0.025 * t) * (1 - 0.9 * tip)
        up = curve + h * 0.5 * (1 + tip * 0.6)
        lo = up - h
        ridge = up - h * 0.36
        sec = [(up + 0.012, 0), (up, th * 0.8), (ridge, th), (lo + h * 0.16, th * 0.34), (lo, 0), (lo + h * 0.16, -th * 0.34), (ridge, -th), (up, -th * 0.8)]
        rings.append([bm.verts.new((x, y, z)) for z, y in sec])
    for a, b in zip(rings, rings[1:]):
        for k in range(8):
            bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]))
    bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("blade"); bm.to_mesh(me); bm.free(); me.materials.append(STEEL)
    link(me, "blade", root)
    cylinder("guard", 0.46, 0.08, STEEL, (-0.05, 0, 0), root, rot=(0, math.pi / 2, 0), verts=36, bevel=0.02)
    cylinder("collar", 0.17, 0.26, SIGNAL, (0.12, 0, 0), root, rot=(0, math.pi / 2, 0), verts=20)
    cylinder("handle", 0.155, 2.5, WRAP, (-1.34, 0, 0), root, rot=(0, math.pi / 2, 0), verts=20)
    cylinder("pommel", 0.175, 0.16, STEEL, (-2.64, 0, 0), root, rot=(0, math.pi / 2, 0), verts=20, bevel=0.03)
    for i in range(13):                                # orange cord showing through the wrap
        for s in (0, math.pi):
            b = slab(f"cord_{i}_{s:.0f}", 0.12, 0.12, 0.02, 0.01, SIGNAL, (-0.27 - i * 0.18, 0.15 * math.cos(s), 0), rot=(0, math.radians(45), 0), parent=root, bevel=0, segs=1)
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


# ---------- Export: join each group per material, so the page draws few objects ----------
def export():
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for root in [o for o in scene.objects if o.type == "EMPTY" and not o.parent]:
        buckets = {}
        def walk(o):
            for c in o.children:
                if c.type == "MESH":
                    buckets.setdefault(c.data.materials[0].name, []).append(c)
                walk(c)
        walk(root)
        group = empty(root.name + "_g")
        for mname, objs in buckets.items():
            jb = bmesh.new()
            uvs = mname.startswith("face_")
            for o in objs:
                tmp = o.evaluated_get(dg).to_mesh().copy(); tmp.transform(root.matrix_world.inverted() @ o.matrix_world)
                jb.from_mesh(tmp)
            m2 = bpy.data.meshes.new(root.name + "_" + mname); jb.to_mesh(m2); jb.free()
            m2.materials.clear(); m2.materials.append(bpy.data.materials[mname])
            link(m2, root.name + "." + mname, group)
        out.append((root, group))
    bpy.ops.object.select_all(action="DESELECT")
    for root, group in out:
        name = root.name; root.name = name + "_src"; group.name = name
        for o in [group] + list(group.children):
            o.select_set(True)
    bpy.data.objects["skyline"].select_set(True)
    path = os.path.join(ROOT, "models", "swft-scene.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_animations=False)
    print("glb", os.path.getsize(path) // 1024, "KB")
    if "--blend" in ARGS:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "scripts", "blender", "swft-scene.blend"))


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
    except ImportError:
        print("Pillow is not installed; frames are in", tmp)


export()
if "--slash" in ARGS:
    slash()
