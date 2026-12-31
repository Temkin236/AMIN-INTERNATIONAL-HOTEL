"""Shared pieces for the 3D pictures: materials, textures and simple furniture. Everything is modelled here; no downloaded models."""
import math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TMP = os.environ.get("RENDER_TMP", "/tmp/amin-render"); os.makedirs(TMP, exist_ok=True)

def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)

def reset(samples, w, h, exposure=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .04
    s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 5; s.cycles.glossy_bounces = 4; s.cycles.transmission_bounces = 6
    s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = exposure
    s.render.image_settings.file_format = "PNG"
    s.world = bpy.data.worlds.new("w")
    return s

def world(color, strength):
    w = bpy.context.scene.world; w.use_nodes = True
    b = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
    b.inputs[0].default_value = rgb(color); b.inputs[1].default_value = strength

_mats = {}
def mat(name, color="#ffffff", rough=.5, metal=0, sheen=0, coat=0, glow=0, glow_color=None, clear=0, image=None, bump=None, bump_strength=.15, scale=None, alpha=1, noise=0, noise_scale=40):
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; p = t.nodes["Principled BSDF"]; i = p.inputs
    i["Base Color"].default_value = rgb(color); i["Roughness"].default_value = rough; i["Metallic"].default_value = metal
    i["Sheen Weight"].default_value = sheen; i["Coat Weight"].default_value = coat; i["Transmission Weight"].default_value = clear; i["Alpha"].default_value = alpha
    if glow: i["Emission Color"].default_value = rgb(glow_color or color); i["Emission Strength"].default_value = glow
    if image:
        n = t.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(image, check_existing=True)
        t.links.new(n.outputs[0], i["Emission Color" if glow else "Base Color"])
        if glow: i["Base Color"].default_value = (0, 0, 0, 1)
    if noise:
        c = t.nodes.new("ShaderNodeTexCoord"); n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = noise_scale; n.inputs["Detail"].default_value = 6
        b = t.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = noise; b.inputs["Distance"].default_value = .01
        t.links.new(c.outputs["Object"], n.inputs["Vector"]); t.links.new(n.outputs[0], b.inputs["Height"]); t.links.new(b.outputs[0], i["Normal"])
    return m

def add(mesh, name, m, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    o = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m: mesh.materials.append(m)
    if smooth:
        for f in mesh.polygons: f.use_smooth = True
    return o

def box(x, y, z, w, d, h, m, r=.0, name="box", rot=0, seg=3):
    """A box with its middle at x, y and its foot at z. r rounds the edges."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, (v.co.z + .5) * h))
    if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, w * .49, d * .49, h * .49), segments=seg, affect="EDGES", profile=.5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return add(me, name, m, (x, y, z), (0, 0, rot), smooth=bool(r) and seg > 2)

def grid(nx, ny, f, m, name="grid", smooth=True, close=False):
    """A surface from f(u, v) -> (x, y, z), with picture coordinates."""
    vs = [f(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    fs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); uv = me.uv_layers.new()
    for l in me.loops: k = l.vertex_index; uv.data[l.index].uv = ((k % (nx + 1)) / nx, (k // (nx + 1)) / ny)
    me.update(); return add(me, name, m, smooth=smooth)

def lathe(x, y, z, profile, m, seg=40, name="lathe"):
    return grid(seg, len(profile) - 1, lambda u, v: (lambda p: (x + math.cos(u * math.tau) * p[0], y + math.sin(u * math.tau) * p[0], z + p[1]))(profile[round(v * (len(profile) - 1))]), m, name)

def tube(points, r, m, name="tube"):
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 4
    s = c.splines.new("POLY"); s.points.add(len(points) - 1)
    for p, q in zip(s.points, points): p.co = (*q, 1)
    o = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(o); c.materials.append(m); return o

def area(loc, rot, w, h, power, color="#ffffff", hidden=True):
    l = bpy.data.lights.new("a", "AREA"); l.shape = "RECTANGLE"; l.size = w; l.size_y = h; l.energy = power; l.color = rgb(color)[:3]
    o = bpy.data.objects.new("a", l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if hidden: o.visible_camera = False; o.visible_glossy = False
    return o
def point(loc, power, color="#ffcf8f", r=.05):
    l = bpy.data.lights.new("p", "POINT"); l.energy = power; l.color = rgb(color)[:3]; l.shadow_soft_size = r
    o = bpy.data.objects.new("p", l); bpy.context.collection.objects.link(o); o.location = loc; o.visible_camera = False; o.visible_glossy = False; return o
def spot(loc, power, color="#ffe4c4", size=70, to=None):
    l = bpy.data.lights.new("s", "SPOT"); l.energy = power; l.color = rgb(color)[:3]; l.spot_size = math.radians(size); l.spot_blend = .8; l.shadow_soft_size = .04
    o = bpy.data.objects.new("s", l); bpy.context.collection.objects.link(o); o.location = loc; o.visible_glossy = False
    if to: o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o
def sun(direction, power, color, soft=1.0):
    l = bpy.data.lights.new("sun", "SUN"); l.energy = power; l.color = rgb(color)[:3]; l.angle = math.radians(soft)
    o = bpy.data.objects.new("sun", l); bpy.context.collection.objects.link(o); o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler(); return o

def camera(loc, to, lens=24):
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(o); c.lens = lens; c.clip_start = .02
    o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); bpy.context.scene.camera = o; return o
def panorama(loc, facing):
    """A full turn from one point. facing: compass angle in degrees that lands in the middle of the picture."""
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(o); c.type = "PANO"; c.panorama_type = "EQUIRECTANGULAR"; c.clip_start = .02
    o.location = loc; o.rotation_euler = (math.radians(90), 0, math.radians(facing)); bpy.context.scene.camera = o; return o
def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)

# ---- textures, all painted here ----
def _save(im, name): p = os.path.join(TMP, name); im.save(p); return p

def herringbone(name, base, spread=13, px=3072, W=48, k=5):
    """Oak laid in herringbone: each cell knows which plank it belongs to, so the pattern never breaks."""
    b = np.array([int(base[i:i + 2], 16) for i in (1, 3, 5)], float); n = px // W + 1
    yy, xx = np.mgrid[0:n * W, 0:n * W]; cx, cy = xx // W, yy // W; d = (cx - cy) % (2 * k); flat = d < k
    along = np.where(flat, (cx - (cx - d)) * W + xx % W, (2 * k - 1 - d) * W + yy % W); across = np.where(flat, yy % W, xx % W)
    pid = np.where(flat, (cx - d) * 7919 + cy * 104729, cx * 15485863 + (cy - (2 * k - 1 - d)) * 32452843 + 17) % 9973
    r = np.random.default_rng(5); tone = r.normal(0, spread, 9973)[pid]; ph = r.uniform(0, 9, 9973)[pid]; fr = r.uniform(.35, .8, 9973)[pid]
    grain = 6 * np.sin(across * fr + 2.4 * np.sin(along * .011 + ph) + ph * 3) + 4 * np.sin(across * .13 + along * .006 + ph) + r.normal(0, 2.2, across.shape)
    edge = np.minimum.reduce([across, W - 1 - across, along, k * W - 1 - along]); dark = np.where(edge < 1, .5, np.where(edge < 2, .82, 1))
    a = (b + (tone + grain)[:, :, None] * np.array([1, .9, .76])) * dark[:, :, None]
    return _save(Image.fromarray(np.clip(a, 0, 255).astype("uint8")).crop((0, 0, px, px)), name)

def rug(name, field, edge, gold, size=(1200, 860)):
    W, H = size; im = Image.new("RGB", size, field); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, H], outline=edge, width=64); d.rectangle([64, 64, W - 64, H - 64], outline=gold, width=6); d.rectangle([14, 14, W - 14, H - 14], outline=gold, width=5)
    for a in range(70, W - 70, 40):  # stepped diamonds, a common woven border
        for y in (39, H - 39): d.polygon([(a, y), (a + 14, y - 13), (a + 28, y), (a + 14, y + 13)], fill=gold)
    for b in range(80, H - 80, 40):
        for x in (39, W - 39): d.polygon([(x, b), (x + 13, b + 14), (x, b + 28), (x - 13, b + 14)], fill=gold)
    cx, cy = W / 2, H / 2
    for k, c in ((250, gold), (236, edge), (160, gold), (150, field), (80, gold), (70, edge)): d.polygon([(cx - k * 1.35, cy), (cx, cy - k), (cx + k * 1.35, cy), (cx, cy + k)], fill=c)
    a = np.asarray(im).astype(float); a += np.random.default_rng(1).normal(0, 9, a.shape[:2])[:, :, None]
    return _save(Image.fromarray(np.clip(a, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(.6)), name)

def runner(name, base, gold, light, size=(1600, 420)):
    W, H = size; im = Image.new("RGB", size, base); d = ImageDraw.Draw(im)
    for y in (40, H - 52): d.rectangle([0, y, W, y + 10], fill=gold)
    for x in range(0, W, 64):
        for y in (92, H - 92): d.polygon([(x, y), (x + 32, y - 26), (x + 64, y), (x + 32, y + 26)], fill=light); d.polygon([(x + 16, y), (x + 32, y - 13), (x + 48, y), (x + 32, y + 13)], fill=base)
        d.line([(x, H / 2), (x + 32, H / 2 - 18), (x + 64, H / 2)], fill=gold, width=6)
    a = np.asarray(im).astype(float); yy, xx = np.mgrid[0:H, 0:W]; a += (6 * ((xx // 3 + yy // 3) % 2) - 3)[:, :, None]
    return _save(Image.fromarray(np.clip(a, 0, 255).astype("uint8")), name)

def art(name, back, line, size=(900, 640), seed=1):
    """Contour lines of an invented hill, in the manner of the site's own map pattern."""
    W, H = size; r = np.random.default_rng(seed); yy, xx = np.mgrid[0:H, 0:W]; z = np.zeros((H, W))
    for _ in range(9): cx, cy, s = r.uniform(0, W), r.uniform(0, H), r.uniform(90, 260); z += r.uniform(.4, 1.2) * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * s * s))
    f = z / z.max() * 15; e = np.abs((f % 1) - .5); g = np.hypot(*np.gradient(f)) + 1e-6; k = np.clip(2.6 - (.5 - e) / g, 0, 1)
    b, l = (np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) for c in (back, line))
    return _save(Image.fromarray((b + (l - b) * k[:, :, None]).astype("uint8")), name)

def view(name, day, W=4096, H=1500):
    """What the window looks out on: ridges of green hills, painted here. An invented view, like the room."""
    r = np.random.default_rng(11); x = np.arange(W) / W; y = np.linspace(0, 1, H)[:, None]
    top, low = (np.array(c, float) for c in (((84, 146, 204), (236, 226, 200)) if day else ((26, 44, 72), (246, 158, 92))))
    a = top + (low - top) * np.clip(y / .5, 0, 1)[:, :, None] ** 1.5 * np.ones((1, W, 1)); far, near = (np.array(c, float) for c in (((128, 160, 172), (30, 74, 34)) if day else ((150, 104, 92), (9, 26, 24))))
    for i in range(7):
        t = i / 6; h = sum(r.uniform(.4, 1) / f ** 1.05 * np.sin(math.tau * f * x + r.uniform(0, 9)) for f in (1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144)); h = (h - h.min()) / np.ptp(h)
        line = .47 + t * .34 - h * (.17 - .06 * t); m = np.clip((y - line) * H / 1.6, 0, 1); c = far + (near - far) * t ** .85
        tex = sum(np.sin(x * W / q + r.uniform(0, 9) + 3 * np.sin(y * H / q * 1.7 + r.uniform(0, 9))) for q in (5, 9, 17, 40)) * (.3 + 1.6 * t); mist = np.clip((y - line) / .16, 0, 1) * (1 - t) * 26
        a = a * (1 - m[:, :, None]) + (c + (tex + mist)[:, :, None]) * m[:, :, None]
    if not day:
        for _ in range(150): u, v = int(r.uniform(0, W)), int(H * r.uniform(.76, .93)); a[v:v + 3, u:u + 3] = (255, 214, 140)
    return _save(Image.fromarray(np.clip(a, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.1)), name)

def pillow(x, y, z, w, d, h, m, tilt=0, rot=0, seed=0):
    r = random.Random(seed); a, b = r.random() * 6, r.random() * 6
    n = 28
    def f(u, v):
        s, t = u * 2 - 1, v * 2 - 1; e = max(0, (1 - abs(s) ** 3.2)) ** .55 * max(0, (1 - abs(t) ** 3.2)) ** .55
        pinch = 1 - .07 * (1 - (abs(s) * abs(t))) * (abs(s) ** 6 + abs(t) ** 6)
        return s * w / 2 * pinch, t * d / 2 * pinch, e * h * (1 + .05 * math.sin(5 * s + a) * math.sin(4 * t + b))
    objs = [grid(n, n, f, m, "pillow"), grid(n, n, lambda u, v: (lambda p: (p[0], p[1], -p[2] * .5))(f(u, v)), m, "pillow")]
    for o in objs: o.location = (x, y, z + h * .4); o.rotation_euler = (tilt, 0, rot)
    return objs

def curtain(p0, p1, z0, z1, m, folds=9, depth=.055, gather=0, seed=0):
    """Cloth hung from p0 to p1. gather pulls the lower part towards p0, as a tie would."""
    a, b = Vector(p0), Vector(p1); t = (b - a).normalized(); n = Vector((-t.y, t.x)); L = (b - a).length; r = random.Random(seed); ph = r.random() * 6
    def f(u, v):
        z = z1 + (z0 - z1) * v; w = 1 - gather * math.exp(-((v - .62) / .24) ** 2) - gather * .35 * v
        q = a + t * (L * u * w) + n * (depth * (.6 + .4 * v) * math.sin(u * folds * math.tau + ph + .5 * math.sin(3 * v + u * 5)) + .012 * math.sin(u * folds * 2.7 * math.tau))
        return q.x, q.y, z
    return grid(folds * 14, 36, f, m, "curtain")

def plant(x, y, z, pot, leaf, s=1.0, seed=2):
    lathe(x, y, z, [(0, 0), (.13 * s, 0), (.19 * s, .06 * s), (.21 * s, .2 * s), (.17 * s, .34 * s), (.15 * s, .35 * s), (.14 * s, .3 * s), (0, .3 * s)], pot)
    r = random.Random(seed)
    for i in range(26):
        a, L, up = r.random() * math.tau, r.uniform(.5, .95) * s, r.uniform(.45, 1.35)
        def f(u, v, a=a, L=L, up=up):
            t = v; w = .035 * s * math.sin(min(1, t * 1.06) * math.pi) ** .7 * (u - .5) * 2; rr = L * .62 * t ** 1.15 / up ** .5; hh = L * up * t - .5 * L * t ** 2.6
            return x + math.cos(a) * rr - math.sin(a) * w, y + math.sin(a) * rr + math.cos(a) * w, z + .3 * s + hh - abs(u - .5) * .02
        grid(4, 14, f, leaf, "leaf")
