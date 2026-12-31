"""Draws the hotel's street front as a lit model on a plinth: python hotel.py FRAMES WIDTH SAMPLES OUT_DIR [only,these]
Made from published facts (ground floor and six above, gold bands, blue glass, curved balconies, roof sign). Not to scale, and the sides are imagined."""
import sys, math, random
from kit import *

def windows(name, seed, cols=4, w=640, h=360):
    """What shows behind the glass: some rooms lit, some dark, curtains half drawn."""
    r = random.Random(seed); im = Image.new("RGB", (w, h), "#0c2630"); d = ImageDraw.Draw(im); c = w // cols
    for i in range(cols):
        if r.random() < .62:
            warm = r.choice([(255, 176, 84), (255, 158, 66), (255, 192, 112)]); k = r.uniform(.55, 1)
            for y in range(h): t = 1 - .45 * y / h; d.line([(i * c, y), (i * c + c, y)], fill=tuple(int(x * k * t) for x in warm))
            q = int(c * r.uniform(.12, .42)); col = tuple(int(x * k * .5) for x in (214, 140, 74)); side = i * c if r.random() < .5 else i * c + c - q; d.rectangle([side, 0, side + q, h], fill=col)
            for s in range(side, side + q, 9): d.line([(s, 0), (s, h)], fill=tuple(int(x * .72) for x in col), width=2)
            if r.random() < .5: lx = i * c + int(c * .6); d.ellipse([lx - 14, h - 120, lx + 14, h - 92], fill=(255, 240, 205))
    return _save_(im.filter(ImageFilter.GaussianBlur(1.6)), name)
def _save_(im, name): p = os.path.join(TMP, name); im.save(p); return p

def build():
    M = {"wall": mat("wall", "#e8e2d3", .7, noise=.04, noise_scale=8), "stone": mat("stone", "#cfc6b2", .55, noise=.1, noise_scale=6), "gold": mat("gold", "#e9bd66", .3, metal=1), "goldp": mat("goldp", "#e0ae55", .42, metal=.7, coat=.3), "frame": mat("frame", "#0d1b1c", .3, metal=.6), "rail": mat("rail", "#d9dcda", .2, metal=1),
         "pane": mat("pane", "#7fb4c4", .03, alpha=.11, coat=1), "led": mat("led", "#ffd9a0", .5, glow=16, glow_color="#ffb964"), "sign": mat("sign", "#ffd9a0", .5, glow=3.4, glow_color="#ff9d3c"), "blue": mat("blue", "#6f8cff", .5, glow=7, glow_color="#5a78ff"), "floor": mat("floor", "#6b6a61", .3, coat=.3, noise=.08, noise_scale=5), "plinth": mat("plinth", "#0f2c23", .22, coat=.7), "leaf": mat("leaf", "#2d6636", .5), "trunk": mat("trunk", "#5b4632", .8, noise=.5, noise_scale=12), "hedge": mat("hedge", "#244f2e", .8, noise=1, noise_scale=14), "roof": mat("roof", "#39403b", .8)}
    F, G, T, W, D = 3.2, 4.1, 3.7, 17.0, 11.0; Z = G + T; top = Z + 5 * F
    box(0, D / 2 + .5, 0, W - 1.6, D - 1, G, M["stone"]); box(0, D / 2 + .3, G, W - 1.2, D - .8, T, M["wall"]); box(0, D / 2 + .35, Z, W, D, 5 * F, M["wall"]); box(0, D / 2 + .35, top + 1.7, W - .6, D - .6, .3, M["roof"])
    def pane(x, z, w, h, seed, cols, y=0.0):
        g = mat("lit", image=windows(f"win-{seed}-{cols}.png", seed, cols, 160 * cols, 380), glow=1.7); grid(1, 1, lambda u, v: (x - w / 2 + w * u, y - .04, z + h * v), g, smooth=False); box(x, y - .16, z, w, .02, h, M["pane"])
        for i in range(cols + 1): box(x - w / 2 + w * i / cols, y - .14, z, .07, .12, h, M["frame"])
        for q in (z, z + h - .06, z + h * .7): box(x, y - .14, q, w, .12, .06, M["frame"])
    for f in range(5):
        z = Z + f * F
        for s in (-1, 1):
            pane(s * 4.55, z + .85, 4.1, 2.05, 11 + f * 2 + (s > 0), 4)
            box(s * 4.55, -.12, z + .1, 4.4, .26, .62, M["goldp"], .02)  # gold band, with small lamps washing it
            for i in range(3): x = s * 4.55 + (i - 1) * 1.45; box(x, -.32, z + .3, .16, .14, .22, M["led"], .02); point((x, -.55, z + .42), 9, "#ffc987", .05)
            for gx in (2.42, 6.72): box(s * gx, -.14, z, .22, .3, F, M["gold"], .01)
            # little side balcony
            x = s * 7.7; pane(x, z + .35, .9, 2.3, 40 + f * 2 + (s > 0), 1); box(x, -.45, z + .12, 1.35, 1.0, .14, M["wall"], .02); tube([(x - .62, -.03, z + 1.2), (x - .62, -.9, z + 1.2), (x + .62, -.9, z + 1.2), (x + .62, -.03, z + 1.2)], .03, M["rail"])
            for i in range(8): tube([(x - .62 + i * .177, -.9, z + .25), (x - .62 + i * .177, -.9, z + 1.2)], .012, M["rail"])
        for s in (-1, 1):  # the sides are not known: plain windows and the same gold band
            box(s * (W / 2 + .02), D / 2 + .35, z + .1, .12, D - .2, .5, M["goldp"], .02)
            for k in range(3): y = 2.6 + k * 3.2; g = mat("lit", image=windows(f"side-{f}-{k}-{s}.png", 200 + f * 7 + k * 3 + s, 2, 320, 380), glow=1.6); grid(1, 1, lambda u, v: (s * (W / 2 + .03), y - .8 + 1.6 * u, z + 1 + 1.7 * v), g, smooth=False); [box(s * (W / 2 + .05), y + q, z + 1, .08, .07, 1.7, M["frame"]) for q in (-.8, 0, .8)]; [box(s * (W / 2 + .05), y, z + q, .08, 1.66, .07, M["frame"]) for q in (1, 2.65)]
        # curved balcony up the middle
        pane(0, z + .2, 4.3, 2.55, 70 + f, 5, .25)
        arc = [(-2.35 + 4.7 * i / 28, -.15 - 1.25 * math.sin(math.pi * i / 28) ** .75) for i in range(29)]
        me = bpy.data.meshes.new("slab"); n = len(arc); vs = [(x, y, zz) for zz in (z - .02, z + .2) for x, y in arc]; fs = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]; me.from_pydata(vs, [], fs); add(me, "slab", M["wall"])
        tube([(x, y - .02, z + .09) for x, y in arc], .075, M["gold"]); tube([(x, y, z + 1.18) for x, y in arc], .035, M["rail"]); tube([(x, y, z + .72) for x, y in arc], .014, M["rail"])
        for x, y in arc[::1]: tube([(x, y, z + .2), (x, y, z + 1.18)], .013, M["rail"])
        point((0, -.55, z + 2.75), 16, "#ffd7a2", .1); box(0, -.2, z + 2.86, .5, .3, .05, M["led"], .01)
    # crown and roof sign
    box(0, D / 2 + .1, top, W + 1.1, D + 1.1, 1.75, M["goldp"], .05); box(0, D / 2 + .1, top + 1.7, W + 1.3, D + 1.3, .14, M["gold"], .02); box(0, D / 2 + .1, top - .1, W + 1.2, D + 1.2, .14, M["gold"], .02); box(0, -.46, top - .17, W + .6, .06, .06, M["blue"])
    for i in range(13): x = -7.8 + 1.3 * i; box(x, -.5, top + .12, .2, .1, .1, M["led"], .02); point((x, -.78, top + .25), 9, "#ffcf92", .05)
    c = bpy.data.curves.new("t", "FONT"); c.body = "AMIN INT. HOTEL"; c.size = 1.75; c.extrude = .1; c.align_x = "CENTER"; c.space_character = 1.12; c.materials.append(M["sign"]); o = bpy.data.objects.new("t", c); bpy.context.collection.objects.link(o); o.location = (0, -.2, top + 2.05); o.rotation_euler = (math.radians(90), 0, 0)
    for i in range(12): x = -7 + i * 1.27; tube([(x, -.1, top + 1.8), (x, -.1, top + 2.2)], .03, M["frame"])
    # terrace floor and its long balcony, then the entrance
    pane(0, G + .3, 15.2, 3.0, 5, 14, -.05); box(0, -.95, G - .12, W + 1.2, 2.3, .32, M["wall"], .03); box(0, -2.1, G - .16, W + 1.3, .1, .4, M["gold"], .01); box(0, -.25, Z - .34, W + .7, .8, .36, M["goldp"], .02)
    tube([(-8.8, -.1, G + 1.15), (-8.8, -2, G + 1.15), (8.8, -2, G + 1.15), (8.8, -.1, G + 1.15)], .04, M["rail"]); tube([(-8.8, -2, G + .7), (8.8, -2, G + .7)], .016, M["rail"])
    for i in range(61): x = -8.8 + i * 17.6 / 60; tube([(x, -2, G + .2), (x, -2, G + 1.15)], .014, M["rail"])
    pane(-5, .35, 5.2, 3.3, 90, 5, .02); pane(5, .35, 5.2, 3.3, 91, 5, .02); pane(0, .35, 3.9, 3.3, 3, 4, .06)
    for x in (-7.9, -2.25, 2.25, 7.9): box(x, -1.7, 0, .62, .62, G - .1, M["stone"], .04); box(x, -1.7, G - .5, .72, .72, .16, M["gold"], .01)
    for i in range(9): x = -6.8 + i * 1.7; lathe(x, -1.2, G - .14, [(0, 0), (.12, 0)], M["led"], 20); point((x, -1.2, G - .5), 20, "#ffd39c", .08)
    box(0, 4.2, 0, W + 2, 13.6, .34, M["stone"], .03)
    for i in range(3): box(0, -2.95 - i * .42, 0, 7 + i * .9, .5 + i * .02, .27 - i * .09, M["stone"], .015)
    box(0, -.9, .345, 2.2, 3.0, .015, mat("mat", "#7a231d", .9))
    # plinth, palms, hedges and lamps
    lathe(0, 3.4, -.75, [(0, 0), (14.2, 0), (14.3, .08), (14.3, .62), (14.15, .74), (0, .745)], M["plinth"], 160); tube([(14.3 * math.cos(a / 160 * math.tau), 3.4 + 14.3 * math.sin(a / 160 * math.tau), -.2) for a in range(161)], .07, M["gold"])
    lathe(0, 3.4, -.004, [(0, 0), (13.4, 0), (13.42, .004)], M["floor"], 160)
    r = random.Random(3)
    def palm(x, y, h):
        lathe(x, y, 0, [(.0, 0), (.3, 0), (.2, .5), (.17, h * .5), (.15, h), (0, h)], M["trunk"], 16)
        for i in range(17):
            a, up, L = i * 2.4 + r.random() * .5, r.uniform(-.15, 1.1), r.uniform(2.0, 2.6)
            P = lambda t, w: (x + math.cos(a) * L * t * math.cos(up * .7) - math.sin(a) * w, y + math.sin(a) * L * t * math.cos(up * .7) + math.cos(a) * w, h + L * t * math.sin(up) - 1.7 * t * t - abs(w) * .5)
            grid(2, 26, lambda u, v: P(v, (u - .5) * 2 * .34 * math.sin(min(1, v * 1.04) * math.pi) ** .6 * (.55 + .45 * (round(v * 26) % 2))), M["leaf"], "frond", smooth=False)
    for x, y, h in ((-10.6, -2.6, 6.2), (10.6, -2.6, 5.6), (-6.4, -6.0, 4.0), (6.4, -6.0, 4.3), (-11.6, 4, 5), (11.6, 5, 5.4)): palm(x, y, h); point((x + .6, y - .8, .5), 40, "#ffd9a0", .1)
    for s in (-1, 1): box(s * 7.0, -3.6, 0, 4.4, .8, .75, M["hedge"], .18); box(s * 7.0, -4.05, .0, 4.6, .12, .2, M["stone"], .02)
    for x in (-3.9, 3.9):
        for y in (-4.4, -6.6, -8.4): lathe(x, y, 0, [(.1, 0), (.05, .1), (.05, .8), (.09, .82)], M["frame"], 14); lathe(x, y, .82, [(.08, 0), (.08, .22), (0, .24)], M["led"], 14); point((x, y - .0, 1.25), 14, "#ffcf92", .08)

if __name__ == "__main__":
    n, width, samples, out = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]; only = [int(x) for x in sys.argv[5].split(",")] if len(sys.argv) > 5 else range(n)
    s = reset(samples, width, int(width * 1.08), .1); s.render.film_transparent = True; s.render.image_settings.color_mode = "RGBA"; s.render.use_persistent_data = True
    build(); world("#5b7fae", .42); sun((.5, .75, -.42), .55, "#ffb98a", 8); area((-16, -26, 24), (math.radians(52), 0, math.radians(-32)), 14, 14, 2600, "#9fc0f0"); area((20, -22, 10), (math.radians(72), 0, math.radians(42)), 10, 10, 900, "#ffc89a")
    for i in only:
        a = math.radians(-40 + 80 * i / max(1, n - 1)); d = 58; c = (0, 3.4, 11.6)
        if bpy.context.scene.camera: bpy.data.objects.remove(bpy.context.scene.camera)
        camera((c[0] + d * math.sin(a), c[1] - d * math.cos(a), 15.5), c, 56); render(os.path.join(out, f"{i:02d}.png"))
