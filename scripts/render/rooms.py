"""Draws the sample rooms in 3D: python rooms.py KIND day|night still|pano WIDTH SAMPLES OUT.png
These are design pictures, not the hotel's own rooms, and the site says so beside every one of them."""
import sys, math, random
from kit import *

KINDS = {  # width, depth, beds (width each), headboard, runner, rug, wall behind the bed
    "double": dict(W=4.7, D=5.3, beds=[1.6], cloth="#1d4d40", run=("#1c6660", "#d2a856", "#efe3c4"), rug=("#6d2320", "#1f3f37", "#d2a856"), wood="#7a5433", sofa=False),
    "twin": dict(W=5.0, D=5.3, beds=[1.1, 1.1], cloth="#9a4a2c", run=("#a24a2a", "#e0b766", "#f3e5c6"), rug=("#1f4a40", "#7d2f22", "#d9b060"), wood="#8a6440", sofa=False),
    "family": dict(W=7.4, D=5.6, beds=[1.0, 1.7, 1.0], cloth="#2a5f66", run=("#215f68", "#dcb25f", "#f1e6cc"), rug=("#83401f", "#1d4249", "#dcb25f"), wood="#76512f", sofa=False),
    "suite": dict(W=8.4, D=6.2, beds=[2.0], cloth="#15382d", run=("#12392e", "#d8b063", "#ece0c2"), rug=("#153a30", "#5b1d1b", "#d8b063"), wood="#5f4028", sofa=True),
}

def bed(x, y, w, M, seed, posts=False):
    L = 2.05; y0 = y - L
    box(x, y - L / 2, .06, w + .06, L, .24, M["wood"], .02)
    box(x, y - L / 2 + .01, .3, w, L - .04, .24, M["linen"], .07)
    r = random.Random(seed); ph = [r.random() * 6 for _ in range(4)]
    top, side, z1 = .60, .33, .60
    def cover(u, v):  # a quilt that lies on the mattress and falls over three sides
        s = (u - .5) * (w + 2 * side); t = v * (L * .74 + side); hx = w / 2 + .025; Lq = L * .74
        over = max(0, abs(s) - hx); foot = max(0, t - Lq); X = max(-hx, min(hx, s)); Y = y - L * .26 - min(t, Lq + .02)
        drop = max(over, foot); fold = .018 * math.sin(t * 13 + ph[0]) if over else .018 * math.sin(s * 14 + ph[1])
        z = top - drop - .03 * math.exp(-((hx - min(abs(s), hx)) / .06)) * (drop == 0) + (.007 * math.sin(s * 9 + ph[2]) * math.sin(t * 7 + ph[3]) + .004 * math.sin(t * 23 + s * 5) if drop == 0 else 0)
        if over: X += math.copysign(.02 + fold * min(1, over * 5), s)
        if foot: Y -= .02 + fold * min(1, foot * 5)
        return x + X, Y, z
    grid(90, 90, cover, M["quilt"], "quilt")
    def run(u, v):  # the woven band across the foot
        q = cover(.0 + u, (.80 + .19 * v) * (L * .74) / (L * .74 + side)); s = (u - .5) * 2; return x + (q[0] - x) * 1.012, q[1], q[2] + .012
    grid(90, 16, run, M["runner"], "runner")
    box(x, y - .36, .535, w - .03, .5, .085, M["quilt"], .04)  # turned-down sheet under the pillows
    n = 2 if w > 1.3 else 1; pw = min(.72, (w - .1) / n)
    for i in range(n):
        px = x + (i - (n - 1) / 2) * (pw + .04)
        pillow(px, y - .24, .72, pw, .46, .15, M["linen"], tilt=math.radians(58), seed=seed + i)
        pillow(px, y - .42, .68, pw * .82, .38, .14, M["velvet"], tilt=math.radians(52), seed=seed + i + 9)
    pillow(x, y - .57, .655, .46, .27, .11, M["goldcloth"], tilt=math.radians(48), seed=seed + 20)
    # padded headboard in upright panels, with a gold line around it
    H, hw = (1.45 if posts else 1.22), w + .3; k = max(5, round(hw / .2))
    for i in range(k): box(x - hw / 2 + hw * (i + .5) / k, y + .02, .1, hw / k - .004, .1, H - .1, M["velvet"], .035, seg=5)
    box(x, y + .055, .05, hw + .05, .05, H + .0, M["gold"], .004)

def lamp(x, y, z, M, on, power=9):
    lathe(x, y, z, [(0, 0), (.075, 0), (.075, .012), (.018, .03), (.05, .09), (.062, .15), (.045, .21), (.014, .25), (.012, .33)], M["gold"])
    lathe(x, y, z + .3, [(.13, 0), (.095, .2)], M["shade_on"] if on else M["shade"])
    if on: point((x, y, z + .42), power, "#ffd2a0", .04); point((x, y, z + .58), power * .4, "#ffd2a0", .03)

def nightstand(x, y, M, on):
    box(x, y - .2, .12, .48, .4, .42, M["wood"], .012); box(x, y - .2, .535, .5, .42, .02, M["marble"], .005)
    for z in (.18, .36): box(x, y - .405, z, .42, .012, .15, M["wood2"], .004); box(x, y - .42, z + .07, .12, .014, .012, M["gold"], .004)
    for a in (-.2, .2):
        for b in (-.05, -.35): lathe(x + a, y + b, 0, [(.012, 0), (.016, .13)], M["gold"], 14)
    lamp(x, y - .2, .555, M, on)

def armchair(x, y, rot, M, w=.8, seats=1):
    c, s = math.cos(rot), math.sin(rot); P = lambda a, b: (x + a * c - b * s, y + a * s + b * c)
    W = w * seats + .22
    def b(a, bb, z, *d, m="velvet", r=.05): q = P(a, bb); box(q[0], q[1], z, *d, M[m], r, rot=rot, seg=5)
    b(0, 0, .16, W, .78, .18)
    for i in range(seats): a = (i - (seats - 1) / 2) * w; b(a, -.03, .33, w - .02, .66, .15, r=.06); b(a, .3, .4, w - .03, .2, .44, r=.08)
    b(0, .37, .16, W, .12, .62)
    for k in (-1, 1): b(k * (W / 2 - .06), 0, .16, .13, .78, .44, r=.05); q = P(k * (W / 2 - .28), -.12); pillow(q[0], q[1] + 0, .62, .42, .42, .13, M["goldcloth"] if k > 0 else M["runner"], tilt=math.radians(62), rot=rot, seed=k + 3)
    for a in (-W / 2 + .08, W / 2 - .08):
        for d in (-.32, .32): q = P(a, d); lathe(q[0], q[1], 0, [(.012, 0), (.02, .17)], M["gold"], 14)

def build(kind, day):
    K = KINDS[kind]; W, D, H = K["W"], K["D"], 3.0; on = not day
    f, e, g = K["run"]; M = {
        "wall": mat("wall", "#e9e1cf", .85, noise=.06, noise_scale=60), "ceil": mat("ceil", "#f3efe6", .9), "wood": mat("wood", K["wood"], .42, coat=.25, noise=.08, noise_scale=25), "wood2": mat("wood2", K["wood"], .35, coat=.4),
        "linen": mat("linen", "#f4f0e6", .85, sheen=.3, noise=.12, noise_scale=170), "quilt": mat("quilt", "#f1ece0", .8, sheen=.4, noise=.1, noise_scale=120), "velvet": mat("velvet", K["cloth"], .75, sheen=.25, noise=.1, noise_scale=200), "goldcloth": mat("goldcloth", "#b98a3c", .6, sheen=.7, noise=.18, noise_scale=140),
        "gold": mat("gold", "#d7a953", .24, metal=1), "marble": mat("marble", "#e9e4da", .12, coat=.6), "black": mat("black", "#0c0f0e", .18, coat=.5), "steel": mat("steel", "#8f9290", .3, metal=1), "white": mat("white", "#f1eee8", .25, coat=.5),
        "shade": mat("shade", "#efe2c4", .9), "shade_on": mat("shade_on", "#efe2c4", .9, glow=3.2, glow_color="#ffd9ad"), "leaf": mat("leaf", "#2f6a3c", .45, coat=.2), "pot": mat("pot", "#e6dfd0", .5), "sheer": mat("sheer", "#f7f3ea", .9, alpha=.42), "drape": mat("drape", f, .8, sheen=.2, noise=.1, noise_scale=180),
        "glass": mat("glass", "#ffffff", .02, alpha=.12, coat=1), "led": mat("led", "#ffcf8a", .5, glow=14 if on else 3.5, glow_color="#ffd6a0"), "down": mat("down", "#fff1d8", .5, glow=30 if on else 7, glow_color="#ffe2b8"), "basket": mat("basket", "#b5763a", .85, noise=.5, noise_scale=70), "water": mat("water", "#dff1f2", .04, clear=.9),
        "runner": mat("runner", image=runner(f"runner-{kind}.png", f, e, g), rough=.8, sheen=.4, noise=.12, noise_scale=150), "rug": mat("rug", image=rug(f"rug-{kind}.png", *K["rug"]), rough=.95, sheen=.5, noise=.5, noise_scale=150),
        "floor": mat("floor", image=herringbone(f"floor-{kind}.png", {"double": "#a9825a", "twin": "#b08d66", "family": "#a47c55", "suite": "#7d5a3c"}[kind]), rough=.34, coat=.25), "art": mat("art", image=art(f"art-{kind}.png", "#0d2b22", "#d2a856", seed=len(kind) + 3), rough=.5), "art2": mat("art2", image=art(f"art2-{kind}.png", "#efe5cd", "#8a3b1f", (640, 860), 7), rough=.5),
        "view": mat("view", image=view("view-day.png" if day else "view-night.png", day), glow=2.1 if day else 1.15), "screen": mat("screen", image=art("tv.png", "#0c2f28", "#d8b063", (1200, 680), 12), glow=.9 if on else .35)}
    # shell. The window wall is built around its opening.
    grid(1, 1, lambda u, v: (-W / 2 + W * u, D * v, 0), M["floor"], smooth=False)
    wy0, wy1, wz0, wz1 = .75, D - 1.15, .32, 2.45; X = -W / 2
    box(0, D + .1, 0, W + .4, .2, H, M["wall"]); box(0, -.1, 0, W + .4, .2, H, M["wall"]); box(W / 2 + .1, D / 2, 0, .2, D, H, M["wall"])
    box(X - .1, wy0 / 2, 0, .2, wy0, H, M["wall"]); box(X - .1, (wy1 + D) / 2, 0, .2, D - wy1, H, M["wall"]); box(X - .1, (wy0 + wy1) / 2, 0, .2, wy1 - wy0, wz0, M["wall"]); box(X - .1, (wy0 + wy1) / 2, wz1, .2, wy1 - wy0, H - wz1, M["wall"])
    n = max(2, round((wy1 - wy0) / 1.0))
    for i in range(n + 1): box(X - .06, wy0 + (wy1 - wy0) * i / n, wz0, .06, .05, wz1 - wz0, M["black"], .006)
    for z in (wz0, wz1 - .05, 2.0): box(X - .06, (wy0 + wy1) / 2, z, .06, wy1 - wy0, .05, M["black"], .006)
    box(X + .04, (wy0 + wy1) / 2, wz0 - .05, .26, wy1 - wy0 + .1, .05, M["marble"], .01)
    grid(24, 1, lambda u, v: (X - 7 + 3.4 * math.cos((u - .5) * 2.2), D / 2 + 9 * math.sin((u - .5) * 2.6), -3.4 + 8.4 * v), M["view"])
    # ceiling with a sunken tray, a lit cove and small downlights
    tx, ty = W / 2 - .62, .62
    box(0, D / 2, H, W + .4, D + .4, .1, M["ceil"])
    for (cx, cy, w, d) in ((0, ty / 2, W, ty), (0, D - ty / 2, W, ty), (-W / 2 + .31, D / 2, .62, D - 2 * ty), (W / 2 - .31, D / 2, .62, D - 2 * ty)): box(cx, cy, H - .17, w, d, .09, M["ceil"])
    for (cx, cy, w, d) in ((0, ty + .035, 2 * tx, .02), (0, D - ty - .035, 2 * tx, .02), (-tx - .035, D / 2, .02, D - 2 * ty), (tx + .035, D / 2, .02, D - 2 * ty)): box(cx + 0, cy, H - .07, w, d, .02, M["led"])
    for (cx, cy, w, d) in ((0, ty, 2 * tx, .03), (0, D - ty, 2 * tx, .03), (-tx, D / 2, .03, D - 2 * ty), (tx, D / 2, .03, D - 2 * ty)): box(cx, cy, H - .185, w, d, .02, M["gold"])
    nx = max(3, round(W / 1.2))
    for i in range(nx):
        for y in (.3, D - .3):
            x = -W / 2 + W * (i + .5) / nx; lathe(x, y, H - .176, [(0, 0), (.045, 0)], M["down"], 24); lathe(x, y, H - .18, [(.045, 0), (.06, .004), (.062, .01)], M["gold"], 24)
            if on: spot((x, y, H - .2), 26, to=(x, y + (.12 if y < 1 else -.12), 0), size=80)
    for (x, y, w, d) in ((0, D - .008, W, .016), (0, .008, W, .016), (W / 2 - .008, D / 2, .016, D), (X + .008, wy0 / 2, .016, wy0)): box(x, y, 0, w, d, .1, M["wood"], .003)
    # wall behind the beds: fluted wood with a gold line at each end
    beds = K["beds"]; gap = .62; span = sum(beds) + gap * (len(beds) + 1); xs = []; x = -span / 2 + gap + (.35 if kind != "suite" else 1.2)
    for w in beds: xs.append(x + w / 2); x += w + gap
    c0 = (xs[0] - beds[0] / 2 + xs[-1] + beds[-1] / 2) / 2; pw = min(span + .3, W - .3); k = int(pw / .075)
    for i in range(k): box(c0 - pw / 2 + pw * (i + .5) / k, D - .018, .0, .058, .036, H - .19, M["wood2"], .014)
    for s in (-1, 1): box(c0 + s * (pw / 2 + .02), D - .025, 0, .025, .05, H - .19, M["gold"], .003)
    for i, (w, x) in enumerate(zip(beds, xs)): bed(x, D - .16, w, M, 5 + i * 3, kind == "suite")
    ax = xs[len(xs) // 2] if len(xs) % 2 else c0
    aw = 1.25 if kind != "suite" else 1.7; box(ax, D - .06, 1.68, aw, .04, aw * .52, M["gold"], .004); grid(1, 1, lambda u, v: (ax - aw / 2 + .03 + (aw - .06) * u, D - .083, 1.71 + (aw * .52 - .06) * v), M["art"], smooth=False)
    if on: spot((ax, D - .62, H - .22), 34, to=(ax, D, 1.9), size=60)
    ns = [xs[0] - beds[0] / 2 - .34] + [(xs[i] + beds[i] / 2 + xs[i + 1] - beds[i + 1] / 2) / 2 for i in range(len(xs) - 1)] + [xs[-1] + beds[-1] / 2 + .34]
    for x in ns: nightstand(x, D - .05, M, on)
    # rug under the foot of the beds
    rw = min(W - 1.3, sum(beds) + gap * (len(beds) - 1) + 1.5); ry = D - 2.05
    def rg(a, b, w, d): grid(40, 30, lambda u, v: (a + (u - .5) * w, b + (v - .5) * d, .014 + .002 * math.sin(u * 20) * math.sin(v * 17)), M["rug"]); box(a, b, .001, w, d, .011, M["rug"])
    rg(c0, ry, rw, 1.9 if kind != "suite" else 1.7)
    # bench at the foot
    if kind in ("double", "suite"):
        w = beds[0]; box(xs[0], D - 2.62, .3, w * .86, .42, .15, M["velvet"], .05, seg=5)
        for a in (-1, 1): box(xs[0] + a * w * .38, D - 2.62, 0, .03, .36, .3, M["gold"], .006)
    # curtains
    curtain((X + .15, wy0 - .28), (X + .15, wy0 + .5), .02, 2.72, M["drape"], 6, gather=.32, seed=1); curtain((X + .15, wy1 + .28), (X + .15, wy1 - .5), .02, 2.72, M["drape"], 6, gather=.32, seed=2)
    curtain((X + .07, wy0), (X + .07, wy0 + (wy1 - wy0) * .3), .04, 2.7, M["sheer"], 8, .03, seed=3); curtain((X + .07, wy1), (X + .07, wy1 - (wy1 - wy0) * .3), .04, 2.7, M["sheer"], 8, .03, seed=4)
    tube([(X + .13, wy0 - .4, 2.73), (X + .13, wy1 + .4, 2.73)], .016, M["gold"])
    for y in (wy0 - .4, wy1 + .4): lathe(X + .13, y, 2.7, [(0, 0), (.03, .02), (.03, .04), (0, .06)], M["gold"], 16)
    # wall opposite the beds: television on a panel, console below
    tvx = c0 if kind != "suite" else c0; box(tvx, .02, .9, 2.0, .04, 1.4, M["wood2"], .006); box(tvx, .05, 1.12, 1.45, .035, .84, M["black"], .01)
    grid(1, 1, lambda u, v: (tvx + .7 - 1.4 * u, .0695, 1.145 + .79 * v), M["screen"], smooth=False)
    box(tvx, .2, .34, 2.1, .38, .26, M["wood"], .012); box(tvx, .2, .6, 2.14, .4, .025, M["marble"], .006)
    for i in (-1, 0, 1): box(tvx + i * .69, .395, .365, .66, .012, .21, M["wood2"], .004); box(tvx + i * .69, .41, .46, .16, .014, .012, M["gold"], .004)
    lathe(tvx - .8, .2, .625, [(0, 0), (.09, 0), (.13, .07), (.11, .15), (.06, .2), (.07, .23)], M["basket"]); plant(-W / 2 + .42, .4, 0, M["pot"], M["leaf"], 1.25)
    # right-hand wall: desk with chair, little fridge with the kettle, wardrobe
    R = W / 2; dy = 1.95 if kind != "suite" else 2.4
    box(R - .29, dy, .73, .56, 1.3, .035, M["wood2"], .006); box(R - .06, dy, .1, .05, 1.26, .63, M["wood"], .004); box(R - .29, dy + .62, 0, .54, .035, .73, M["wood"], .004)
    grid(1, 1, lambda u, v: (R - .012, dy + .32 - .64 * u, 1.12 + .86 * v), M["art2"], smooth=False); box(R - .006, dy, 1.09, .01, .7, .92, M["gold"], .002); lamp(R - .22, dy + .42, .765, M, on, 5)
    box(R - .3, dy - .08, .77, .22, .3, .012, M["white"], .003); box(R - .29, dy - .1, .783, .19, .27, .004, M["goldcloth"], .001)
    armx, army = R - .78, dy - .05; box(armx, army, .43, .46, .46, .07, M["velvet"], .03, seg=5); box(armx - .23, army, .48, .05, .44, .44, M["velvet"], .024, seg=5)
    for a in (-.19, .19):
        for b in (-.19, .19): lathe(armx + a, army + b, 0, [(.011, 0), (.016, .44)], M["gold"], 12)
    fy = dy - .65 - .3; box(R - .29, fy, .0, .56, .58, .9, M["wood"], .008); box(R - .575, fy, .05, .02, .5, .8, M["steel"], .006); box(R - .592, fy - .2, .45, .018, .02, .28, M["gold"], .004); box(R - .29, fy, .9, .58, .6, .02, M["marble"], .005)
    lathe(R - .3, fy, .922, [(0, 0), (.2, 0), (.205, .014), (.19, .006)], M["gold"]); lathe(R - .34, fy + .06, .93, [(0, 0), (.075, 0), (.08, .05), (.06, .16), (.045, .19), (.012, .2), (.012, .22), (0, .225)], M["white"]); tube([(R - .34, fy + .13, 1.1), (R - .34, fy + .19, 1.08), (R - .34, fy + .19, .98), (R - .34, fy + .135, .96)], .009, M["white"])
    for a, b in ((-.12, -.07), (-.02, -.12)): lathe(R - .3 + a, fy + b, .93, [(0, .004), (.028, 0), (.033, .1), (.03, .1), (.026, .008)], M["water"], 24)
    wy = D - .95 if kind != "twin" else D - .8; ww = 1.3; wd = .56
    if kind in ("suite", "family") or R - .6 > ns[-1] + .3:
        box(R - wd / 2, wy, 0, wd, ww, 2.5, M["wood"], .008)
        for a in (-1, 1): box(R - wd - .012, wy + a * ww / 4, .06, .024, ww / 2 - .012, 2.38, M["wood2"], .005); box(R - wd - .03, wy + a * .05, 1.0, .018, .016, .5, M["gold"], .004)
    # way in, on the wall opposite the beds near the desk
    dx = R - .62 if kind != "suite" else R - .75; box(dx, .012, 0, .98, .03, 2.18, M["wood"], .004); box(dx, .03, .01, .88, .03, 2.12, M["wood2"], .004); box(dx - .36, .055, .96, .06, .02, .22, M["black"], .006); tube([(dx - .36, .07, 1.04), (dx - .36, .11, 1.04), (dx - .24, .11, 1.04)], .009, M["gold"])
    if K["sofa"]:
        sx, sy = X + 1.95, 2.0
        rg(sx, sy + .05, 2.7, 2.3); armchair(sx, sy - 1.05 + 0, math.pi, M, .82, 2); armchair(sx - .15, sy + 1.25, 0, M, .74); 
        lathe(sx, sy, .0, [(0, 0), (.24, 0), (.24, .015), (.05, .03), (.05, .36), (.42, .37), (.43, .385), (.42, .4), (0, .4)], M["gold"], 56); lathe(sx, sy, .401, [(0, 0), (.4, 0), (.405, .012), (.4, .02), (0, .02)], M["marble"], 56)
        lathe(sx + .1, sy, .42, [(0, 0), (.08, 0), (.17, .07), (.165, .075), (.075, .012), (0, .012)], M["basket"]); [lathe(sx + .1 + a, sy + b, .44, [(0, 0), (.035, .01), (.045, .045), (.03, .08), (0, .088)], M["goldcloth"], 20) for a, b in ((0, 0), (.07, .03), (-.05, .05), (.02, -.07))]
        plant(X + .62, D - .5, 0, M["pot"], M["leaf"], 1.5, 6); grid(1, 1, lambda u, v: (X + 1.28 + .78 * u, D - .03, 1.12 + 1.05 * v), M["art2"], smooth=False); box(X + 1.67, D - .012, 1.09, .84, .022, 1.11, M["gold"], .003)
        if on: spot((X + 1.67, D - .6, H - .22), 22, to=(X + 1.67, D, 1.6), size=55)
        cx, cy = c0 * .5, D / 2 - .1  # hanging rings of light
        for rr, z in ((.62, 2.32), (.42, 2.12), (.24, 1.95)):
            pts = [(cx + rr * math.cos(a / 60 * math.tau), cy + rr * math.sin(a / 60 * math.tau), z) for a in range(61)]; tube(pts, .02, M["gold"]); tube([(p[0], p[1], p[2] - .02) for p in pts], .012, M["down"])
            for a in range(3): q = a / 3 * math.tau; tube([(cx + rr * math.cos(q), cy + rr * math.sin(q), z), (cx, cy, H)], .003, M["gold"])
            if on: point((cx, cy, z), 14, "#ffd39a", .2)
    # light
    if day:
        world("#dfeaf2", .5); sun((.86, .22, -.46), 5.5, "#fff0d2", 1.2); area((X + .1, (wy0 + wy1) / 2, (wz0 + wz1) / 2), (0, math.radians(-90), 0), wz1 - wz0, wy1 - wy0, 26 * W, "#eef5ff"); area((0, D / 2, H - .22), (0, 0, 0), W * .6, D * .6, 9 * W, "#fff6ea")
    else:
        world("#35586e", .5); area((X + .1, (wy0 + wy1) / 2, (wz0 + wz1) / 2), (0, math.radians(-90), 0), wz1 - wz0, wy1 - wy0, 16, "#8fb4d8"); area((0, D / 2, H - .1), (0, 0, 0), W * .7, D * .7, 7 * W, "#ffe6cb")
    return K, W, D, xs, c0

if __name__ == "__main__":
    kind, when, how, width, samples, out = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
    day = when == "day"; reset(samples, width, width // 2 if how == "pano" else width * 3 // 4, exposure=.15 if day else .25)
    K, W, D, xs, c0 = build(kind, day)
    if how == "pano": panorama(({"suite": .55}.get(kind, .1), D * .42, 1.5), 12)
    else: camera((W / 2 - (1.25 if kind != "suite" else 1.35), .3, 1.5), (-W * .1, D, .98), {"double": 19, "twin": 19, "family": 18, "suite": 18}[kind])
    render(out)
