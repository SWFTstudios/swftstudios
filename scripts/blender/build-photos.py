"""The example contractor's job photos: a house with a new deck, the deck up close
and a cedar fence, path traced in Cycles. They go on the prints and the laptop
in the homepage scene (scripts/blender/faces.html).

  python scripts/blender/build-photos.py [house deck fence] [--draft]
"""
import bpy, math, os, random, sys
import numpy as np
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "photos")
DRAFT = "--draft" in sys.argv
WANT = [a for a in sys.argv[1:] if a in ("house", "deck", "fence")] or ["house", "deck", "fence"]
random.seed(3); rng = np.random.default_rng(3)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene


def shader(name, a, b, rough=0.6, scale=(1, 1, 1), noise=6.0, bump=0.2, per_object=0.0, kind="noise"):
    """Two tones mixed by stretched noise, bump from the same noise, and a little change from piece to piece."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; p = n["Principled BSDF"]
    tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = scale
    l.new(tc.outputs["Object"], mp.inputs[0])
    info = n.new("ShaderNodeObjectInfo"); off = n.new("ShaderNodeVectorMath"); off.operation = "ADD"
    mul = n.new("ShaderNodeVectorMath"); mul.operation = "SCALE"; mul.inputs["Scale"].default_value = 60
    comb = n.new("ShaderNodeCombineXYZ"); [l.new(info.outputs["Random"], comb.inputs[i]) for i in range(3)]
    l.new(comb.outputs[0], mul.inputs[0]); l.new(mp.outputs[0], off.inputs[0]); l.new(mul.outputs[0], off.inputs[1])
    t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = noise; t.inputs["Detail"].default_value = 8; t.inputs["Roughness"].default_value = 0.65
    if kind == "wood": t.inputs["Distortion"].default_value = 0.8
    l.new(off.outputs[0], t.inputs["Vector"])
    r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = 0.32; r.color_ramp.elements[1].position = 0.70
    r.color_ramp.elements[0].color = (*a, 1); r.color_ramp.elements[1].color = (*b, 1); l.new(t.outputs[0], r.inputs[0])
    hsv = n.new("ShaderNodeHueSaturation"); l.new(r.outputs[0], hsv.inputs["Color"])
    mr = n.new("ShaderNodeMapRange"); mr.inputs[3].default_value = 1 - per_object; mr.inputs[4].default_value = 1 + per_object
    l.new(info.outputs["Random"], mr.inputs[0]); l.new(mr.outputs[0], hsv.inputs["Value"]); l.new(hsv.outputs[0], p.inputs["Base Color"])
    bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = 0.01
    l.new(t.outputs[0], bp.inputs["Height"]); l.new(bp.outputs[0], p.inputs["Normal"]); p.inputs["Roughness"].default_value = rough
    return m


CEDAR = shader("cedar", (0.20, 0.075, 0.028), (0.50, 0.235, 0.095), 0.5, (0.35, 7, 7), 3.2, 0.35, 0.22, "wood")
CEDARV = shader("cedar_v", (0.27, 0.115, 0.045), (0.60, 0.32, 0.14), 0.6, (7, 7, 0.4), 3.2, 0.4, 0.2, "wood")
SIDING = shader("siding", (0.74, 0.72, 0.67), (0.82, 0.80, 0.75), 0.55, (1, 8, 8), 5, 0.06, 0.03)
TRIM = shader("trim", (0.86, 0.85, 0.82), (0.9, 0.89, 0.86), 0.45, bump=0.04)
SHINGLE = shader("shingle", (0.018, 0.018, 0.020), (0.075, 0.072, 0.07), 0.9, noise=40, bump=0.8, per_object=0.45)
SOIL = shader("soil", (0.02, 0.035, 0.010), (0.05, 0.08, 0.02), 1, noise=3)
GRASS = shader("grass", (0.035, 0.085, 0.012), (0.12, 0.20, 0.035), 0.6, noise=0.7, bump=0)
LEAF = shader("leaf", (0.018, 0.055, 0.010), (0.085, 0.16, 0.030), 0.5, noise=1.5, bump=0)
BARK = shader("bark", (0.05, 0.035, 0.025), (0.13, 0.095, 0.07), 0.9, (3, 3, 0.6), 6, 0.9)
DOOR = shader("door", (0.10, 0.020, 0.012), (0.14, 0.03, 0.018), 0.35, (6, 6, 0.5), 4, 0.06)
STEEL = shader("steel", (0.3, 0.3, 0.31), (0.4, 0.4, 0.41), 0.3); STEEL.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1
CLOTH = shader("cloth", (0.62, 0.58, 0.50), (0.72, 0.68, 0.60), 0.95, noise=60, bump=0.3)
GLASS = bpy.data.materials.new("glass"); GLASS.use_nodes = True; _p = GLASS.node_tree.nodes["Principled BSDF"]
_p.inputs["Base Color"].default_value = (0.02, 0.025, 0.03, 1); _p.inputs["Roughness"].default_value = 0.02; _p.inputs["Emission Color"].default_value = (1, 0.62, 0.28, 1); _p.inputs["Emission Strength"].default_value = 0.16


def add(name, me, m, bevel=0.0):
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); me.materials.append(m)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 2; b.limit_method = "ANGLE"
        for p in me.polygons: p.use_smooth = True
    return o


def box(w, d, h, at, m, bevel=0.006, rot=(0, 0, 0)):
    v = [(sx * w / 2, sy * d / 2, sz * h / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new("box"); me.from_pydata(v, [], f)
    o = add("box", me, m, bevel); o.location = at; o.rotation_euler = rot; return o


def soup(name, tris, m):
    """Many loose triangles as one mesh: grass blades and leaves."""
    n = len(tris); me = bpy.data.meshes.new(name)
    me.vertices.add(n * 3); me.vertices.foreach_set("co", tris.reshape(-1).astype(np.float32))
    me.loops.add(n * 3); me.loops.foreach_set("vertex_index", np.arange(n * 3, dtype=np.int32))
    me.polygons.add(n); me.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, dtype=np.int32))
    me.update(); return add(name, me, m)


def lawn(x0, x1, y0, y1, n, h=0.07):
    n = n // (6 if DRAFT else 1)
    p = np.stack([rng.uniform(x0, x1, n), rng.uniform(y0, y1, n), np.zeros(n)], 1)
    a = rng.uniform(0, 6.283, n); w = np.stack([np.cos(a), np.sin(a), a * 0], 1) * rng.uniform(0.003, 0.007, n)[:, None]
    tip = p + np.stack([rng.normal(0, 0.03, n), rng.normal(0, 0.03, n), rng.uniform(0.5, 1.3, n) * h], 1)
    soup("lawn", np.stack([p - w, p + w, tip], 1), GRASS)
    bpy.ops.mesh.primitive_plane_add(size=200); bpy.context.object.data.materials.append(SOIL)


def bush(at, r, n, squash=0.8, leaf=0.05):
    n = n // (4 if DRAFT else 1)
    c = rng.normal(0, 1, (14, 3)); c /= np.linalg.norm(c, axis=1)[:, None]; c *= r * 0.55
    d = rng.normal(0, 1, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    p = c[rng.integers(0, 14, n)] + d * (r * 0.55 * rng.uniform(0.75, 1.05, n))[:, None]; p[:, 2] *= squash
    u = rng.normal(0, 1, (n, 3)); u /= np.linalg.norm(u, axis=1)[:, None]; v = np.cross(u, d); s = rng.uniform(0.6, 1.3, n)[:, None] * leaf
    p += np.array(at); soup("bush", np.concatenate([np.stack([p - v * s * .5, p + v * s * .5, p + u * s], 1), np.stack([p - v * s * .5, p - u * s, p + v * s * .5], 1)]), LEAF)


def tree(x, y, h, r):
    bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.05 * h, radius2=0.02 * h, depth=h, location=(x, y, h / 2)); bpy.context.object.data.materials.append(BARK)
    for i in range(6): bush((x + random.uniform(-.6, .6) * r, y + random.uniform(-.6, .6) * r, h * random.uniform(.72, 1.15)), r * random.uniform(.6, .9), 9000, 0.85, 0.10 + 0.012 * h)


def treeline(y, x0, x1, step=2.2):
    x = x0
    while x < x1: bush((x, y + random.uniform(-1.5, 1.5), random.uniform(.8, 2.2)), random.uniform(2.0, 3.4), 5000, 1.0, .22); x += step


def house():
    W, D, H = 9.0, 6.0, 3.0; n = 20; bh = H / n
    for i in range(n): # lap siding, each board leaning out over the one below
        z = 0.5 + bh * (i + 0.5)
        for (w, d, x, y, rz) in ((W, 0.03, 0, -D / 2, 0), (D, 0.03, -W / 2, 0, math.pi / 2), (D, 0.03, W / 2, 0, -math.pi / 2)):
            box(w, d, bh * 1.12, (x, y, z), SIDING, 0.003, (math.radians(-6 if rz <= 0 else 6), 0, rz) if rz == 0 else (0, 0, rz))
    box(W - .1, D - .1, 0.5, (0, 0, .25), TRIM)
    for sx in (-1, 1): box(0.14, 0.1, H, (sx * W / 2, -D / 2 - .02, .5 + H / 2), TRIM)
    pitch = math.radians(34); L = (D / 2 + .5) / math.cos(pitch); rh = math.tan(pitch) * D / 2
    for side in (-1, 1): # shingles, row by row
        rows = 26
        for r in range(rows):
            t = (r + .5) / rows; y = side * (D / 2 + .5) * (1 - t); z = 0.5 + H + rh - abs(y) * math.tan(pitch) + .05
            x = -W / 2 - .4 - random.uniform(0, .3)
            while x < W / 2 + .4:
                w = random.uniform(.25, .42)
                if side < 0: box(w - .008, L / rows * 1.35, .02, (x + w / 2, y, z), SHINGLE, 0, (math.radians(34 - 3), 0, 0))
                x += w
            if side > 0 and r == 0: box(W + .8, L, .04, (0, (D / 2 + .5) / 2, .5 + H + rh / 2), SHINGLE, 0, (-pitch, 0, 0))
    for sx in (-1, 1):
        me = bpy.data.meshes.new("gable"); me.from_pydata([(sx * W / 2, -D / 2, .5 + H), (sx * W / 2, D / 2, .5 + H), (sx * W / 2, 0, .5 + H + rh)], [], [(0, 1, 2)]); add("gable", me, SIDING)
    box(W + .9, .05, .2, (0, -D / 2 - .5, .5 + H - .25), TRIM)
    def window(x, w, h, z):
        y = -D / 2 - .03
        box(w, .02, h, (x, y, z), GLASS, 0)
        for sx in (-1, 1): box(.11, .07, h + .2, (x + sx * (w / 2 + .05), y - .02, z), TRIM)
        for sz in (-1, 1): box(w + .3, .09, .11, (x, y - .03, z + sz * (h / 2 + .05)), TRIM)
        box(.035, .04, h, (x, y - .02, z), TRIM, .003); box(w, .04, .035, (x, y - .02, z), TRIM, .003)
    window(-2.9, 1.5, 1.4, 2.2); window(3.0, 1.7, 1.4, 2.2)
    for k in (-1, 1): # glazed double doors onto the deck
        box(.82, .05, 2.1, (k * .43, -D / 2 - .03, 1.58), GLASS, 0)
        for e in (-1, 1): box(.1, .08, 2.15, (k * .43 + e * .38, -D / 2 - .05, 1.58), DOOR)
        for z in (.62, 1.4, 2.6): box(.8, .08, .1, (k * .43, -D / 2 - .05, z), DOOR)
    for k in (-1, 1): box(.12, .1, 2.3, (k * .92, -D / 2 - .04, 1.62), TRIM)
    box(2.1, .12, .14, (0, -D / 2 - .05, 2.78), TRIM)


def deck(w=6.4, d=3.0, y1=-3.05, z=.5, steps=True):
    b, gap = .14, .008; n = int(d / (b + gap))
    for i in range(n): box(w, b, .035, (0, y1 - (i + .5) * (b + gap), z), CEDAR, .005)
    y0 = y1 - n * (b + gap)
    box(w, .04, .24, (0, y0 - .02, z - .11), CEDAR); [box(.04, d, .24, (sx * w / 2, y1 - d / 2, z - .11), CEDAR) for sx in (-1, 1)]
    def rail(x0, ya, x1, yb, posts=(0, 1)):
        L = math.hypot(x1 - x0, yb - ya); a = math.atan2(yb - ya, x1 - x0); mid = ((x0 + x1) / 2, (ya + yb) / 2)
        box(L, .12, .04, (*mid, z + 1.0), CEDAR, .006, (0, 0, a)); box(L, .045, .08, (*mid, z + .93), CEDAR, .005, (0, 0, a)); box(L, .045, .08, (*mid, z + .14), CEDAR, .005, (0, 0, a))
        k = int(L / .12)
        for i in range(1, k): box(.035, .035, .74, (x0 + (x1 - x0) * i / k, ya + (yb - ya) * i / k, z + .54), CEDARV, .004)
        for (x, y) in [((x0, ya), (x1, yb))[i] for i in posts]: box(.1, .1, 1.12, (x, y, z + .5), CEDARV, .008); box(.14, .14, .03, (x, y, z + 1.08), CEDARV, .008)
    rail(-w / 2 + .05, y0 + .05, -.85, y0 + .05); rail(.85, y0 + .05, w / 2 - .05, y0 + .05)
    rail(-w / 2 + .05, y0 + .05, -w / 2 + .05, y1 - .05, (1,)); rail(w / 2 - .05, y0 + .05, w / 2 - .05, y1 - .05, (1,))
    if steps:
        for i in range(2):
            for j in range(2): box(1.7, .15, .035, (0, y0 - .12 - i * .32 - j * .16, z - .17 * (i + 1)), CEDAR, .005)
            box(1.7, .03, .16, (0, y0 - .05 - i * .32, z - .09 - .17 * i), CEDAR)
    return y0


def chair(x, y, z, a):
    P = bpy.data.objects.new("chair", None); S.collection.objects.link(P); P.location = (x, y, z); P.rotation_euler = (0, 0, a)
    parts = [box(.62, .6, .13, (0, 0, .42), CLOTH, .04), box(.62, .13, .5, (0, .3, .68), CLOTH, .04, (math.radians(-12), 0, 0))]
    for sx in (-1, 1): parts += [box(.05, .7, .05, (sx * .36, 0, .6), CEDAR), box(.05, .05, .6, (sx * .36, -.32, .3), CEDAR), box(.05, .05, .8, (sx * .36, .32, .4), CEDAR)]
    for p in parts: p.parent = P


def light(elev, turn, strength=.72, sun=5.6):
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; nt = w.node_tree
    sky = nt.nodes.new("ShaderNodeTexSky")
    kinds = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
    sky.sky_type = next(k for k in ("MULTIPLE_SCATTERING", "NISHITA", "SINGLE_SCATTERING") if k in kinds)
    sky.sun_elevation = math.radians(elev); sky.sun_rotation = math.radians(turn); sky.sun_disc = False
    nt.links.new(sky.outputs[0], nt.nodes["Background"].inputs[0]); nt.nodes["Background"].inputs[1].default_value = .16 * strength
    ld = bpy.data.lights.new("sun", "SUN"); ld.energy = sun; ld.angle = math.radians(1.2); ld.color = (1, .80, .58)
    o = bpy.data.objects.new("sun", ld); S.collection.objects.link(o)
    a, e = math.radians(turn), math.radians(elev); d = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()


def shoot(name, at, to, lens, fstop=None):
    cd = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", cd); S.collection.objects.link(o); o.location = at; cd.lens = lens
    v = Vector(to) - Vector(at); o.rotation_euler = v.to_track_quat("-Z", "Y").to_euler(); S.camera = o
    if fstop: cd.dof.use_dof = True; cd.dof.focus_distance = v.length; cd.dof.aperture_fstop = fstop
    S.render.engine = "CYCLES"; c = S.cycles; c.samples = 24 if DRAFT else 110; c.use_denoising = True; c.max_bounces = 6; c.use_adaptive_sampling = True
    S.render.resolution_x, S.render.resolution_y = (480, 320) if DRAFT else (1200, 800); S.render.threads_mode = "AUTO"
    S.view_settings.view_transform = "AgX"; S.view_settings.look = "AgX - Medium High Contrast"; S.view_settings.exposure = .35
    S.render.image_settings.file_format = "JPEG"; S.render.image_settings.quality = 90; os.makedirs(OUT, exist_ok=True)
    S.render.filepath = os.path.join(OUT, name + ".jpg"); bpy.ops.render.render(write_still=True); print("photo", name)


name = WANT[0]
if len(WANT) > 1:
    import subprocess
    for w in WANT: subprocess.run([sys.executable, os.path.abspath(__file__), w] + (["--draft"] if DRAFT else []), check=True)
    sys.exit()
if name == "house":
    house(); y0 = deck(); lawn(-9, 9, -13, -2.8, 420000); chair(-2.2, -4.4, .52, .5); chair(-1.1, -4.0, .52, -.25); chair(2.2, -4.2, .52, -.4)
    for x, r in ((-4.6, .55), (-3.9, .4), (4.0, .45), (4.8, .6), (5.6, .5)): bush((x, -3.9 + random.uniform(-.3, .3), .35), r, 14000)
    for x, y, h, r in ((-9, 7, 7, 2.6), (-4, 10, 8.5, 2.8), (3, 11, 8, 3), (9, 8, 8, 3), (13, 3, 6.5, 2.4), (-13, 2, 7, 2.6)): tree(x, y, h, r)
    treeline(19, -26, 75); light(17, 232); shoot("house", (-5.6, -12.2, 1.75), (.15, -2.4, 2.05), 34)
elif name == "deck":
    house(); deck(); lawn(-6, 6, -9, -5.5, 60000); chair(.5, -3.75, .52, .25); chair(1.7, -3.8, .52, -.3)
    for x, y, h, r in ((9, -1, 6, 2.6), (12, -6, 7, 2.8), (8, 5, 7, 2.6), (15, 1, 8, 3)): tree(x, y, h, r)
    for i in range(5): bush((4.2 + i * .9, -5.4 + i * .5, .4), .6, 12000)
    
    for k in range(9): bush((17 + random.uniform(-1, 1), -14 + k * 3.2, 1.4), 2.6, 5000, 1.0, .2)
    light(17, 226); shoot("deck", (-2.7, -5.75, 1.5), (1.6, -4.1, .55), 28, 2.8)
else:
    x = -5.0; i = 0
    while x < 9:
        w = .14; h = 1.8 + random.uniform(-.006, .006); box(w - .006, .02, h, (x, random.uniform(-.004, .004), h / 2 + .06), CEDARV, .003, (0, random.uniform(-.003, .003), 0)); x += w; i += 1
        if i % 16 == 0: box(.1, .1, 2.0, (x, .07, 1.0), CEDARV, .008); box(.15, .15, .03, (x, .07, 2.02), CEDARV, .008)
    box(14.2, .05, .05, (2, 0, 1.90), CEDAR); box(14.2, .11, .03, (2, 0, 1.94), CEDAR)
    lawn(-5, 9, -5, .4, 380000); [bush((k * 1.5 - 3, -.55 + random.uniform(-.1, .1), .22), random.uniform(.22, .4), 9000) for k in range(8)]
    for x, y, h, r in ((-4, 6, 6.5, 2.5), (1, 8, 7.5, 2.8), (6, 6, 6, 2.4), (11, 7, 8, 3)): tree(x, y, h, r)
    treeline(16, -14, 85); light(22, 228); shoot("fence", (-3.0, -3.0, 1.35), (2.2, .1, .95), 30, 4)
