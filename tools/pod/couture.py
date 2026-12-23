# Painterly "couture" evening-gown prints (watercolor florals, baroque gold, indigo washes).
# Original designs, seamless tiles. Usage: python3 tools/pod/couture.py [N]  -> renders missing ones, appends to content/pod_aop.json
import cairocffi as cairo, numpy as np, cv2, math, random, json, os, sys
OUT = 'public/pod-aop'; T = 1200; SIZE = 4000

def hx(c, a=1.0):
    c = c.lstrip('#'); return (int(c[0:2], 16) / 255, int(c[2:4], 16) / 255, int(c[4:6], 16) / 255, a)

def surf():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, T, T); return s, cairo.Context(s)

def to_np(s):
    a = np.frombuffer(s.get_data(), np.uint8).reshape(T, T, 4)[:, :, :3].copy()
    return a  # BGR

def tiled(ctx, x, y, fn, pad=420):
    for dx in (-T, 0, T):
        for dy in (-T, 0, T):
            X, Y = x + dx, y + dy
            if -pad < X < T + pad and -pad < Y < T + pad:
                ctx.save(); ctx.translate(X, Y); fn(ctx); ctx.restore()

def petal_path(ctx, L, W, wob):
    ctx.move_to(0, 0)
    ctx.curve_to(W * 0.9, -L * 0.15 + wob, W * 1.1, -L * 0.8, wob * 0.5, -L)
    ctx.curve_to(-W * 1.1, -L * 0.8 - wob, -W * 0.9, -L * 0.15, 0, 0)
    ctx.close_path()

def wash(ctx, path_fn, col, layers=4, alpha=0.22, edge=0.35, R=None):
    # watercolor: several jittered translucent fills + darker pooled edge
    for i in range(layers):
        ctx.save(); ctx.translate(R.uniform(-4, 4), R.uniform(-4, 4)); ctx.scale(R.uniform(.94, 1.04), R.uniform(.94, 1.04))
        path_fn(ctx); ctx.set_source_rgba(*hx(col, alpha)); ctx.fill(); ctx.restore()
    path_fn(ctx); ctx.set_source_rgba(*hx(col, edge)); ctx.set_line_width(2.2); ctx.stroke()

def flower(ctx, R, r, c1, c2, c3, layers=4, petals=8):
    for k in range(layers):
        rr = r * (1 - k * 0.2); n = petals - k
        col = [c1, c2, c1, c3][k % 4]
        off = R.uniform(0, 360)
        for i in range(n):
            a = math.radians(off + i * 360 / n)
            ctx.save(); ctx.rotate(a + math.pi / 2)
            L, W, wob = rr, rr * R.uniform(.42, .58), R.uniform(-rr * .15, rr * .15)
            wash(ctx, lambda c: petal_path(c, L, W, wob), col, 3, 0.2 + k * 0.05, 0.3, R)
            ctx.restore()
    ctx.arc(0, 0, r * 0.12, 0, 2 * math.pi); ctx.set_source_rgba(*hx(c3, .7)); ctx.fill()

def leafy(ctx, R, L, col, vein=None):
    W = L * 0.32
    def p(c):
        c.move_to(0, 0); c.curve_to(W, -L * .3, W * .8, -L * .8, 0, -L); c.curve_to(-W * .8, -L * .8, -W, -L * .3, 0, 0); c.close_path()
    wash(ctx, p, col, 3, 0.28, 0.4, R)
    if vein:
        ctx.move_to(0, 0); ctx.line_to(0, -L * .95); ctx.set_source_rgba(*hx(vein, .35)); ctx.set_line_width(2); ctx.stroke()

def blob(ctx, R, r, col, a=0.12):
    pts = [(math.cos(t) * r * R.uniform(.6, 1.2), math.sin(t) * r * R.uniform(.6, 1.2)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
    def p(c):
        c.move_to(*pts[0])
        for i in range(len(pts)):
            x0, y0 = pts[i]; x1, y1 = pts[(i + 1) % len(pts)]
            c.curve_to(x0 + (x1 - x0) * .3 - (y1 - y0) * .2, y0 + (y1 - y0) * .3 + (x1 - x0) * .2, x1 - (x1 - x0) * .3 - (y1 - y0) * .2, y1 - (y1 - y0) * .3 + (x1 - x0) * .2, x1, y1)
        c.close_path()
    wash(ctx, p, col, 3, a, a * 1.3, R)

def paper(img, R, strength=10):
    n = np.random.default_rng(R.randrange(1 << 30)).normal(0, 1, (T // 4, T // 4)).astype(np.float32)
    n = cv2.resize(n, (T, T), interpolation=cv2.INTER_CUBIC)
    n = np.concatenate([n, n[:, :1]], 1)[:, :T]  # keep shape
    out = img.astype(np.int16) + (n[:, :, None] * strength).astype(np.int16)
    return np.clip(out, 0, 255).astype(np.uint8)

def soften(img, k=3):
    big = np.tile(img, (3, 3, 1)); big = cv2.GaussianBlur(big, (0, 0), k)
    return big[T:2 * T, T:2 * T].copy()

def scatter(R, n, mind):
    pts = []
    tries = 0
    while len(pts) < n and tries < 5000:
        tries += 1; x, y = R.uniform(0, T), R.uniform(0, T)
        ok = True
        for px, py in pts:
            dx = min(abs(x - px), T - abs(x - px)); dy = min(abs(y - py), T - abs(y - py))
            if dx * dx + dy * dy < mind * mind: ok = False; break
        if ok: pts.append((x, y))
    return pts

# ---------- designs ----------
def garden(R, bg, washes, leaves, flowers, centre):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    for x, y in scatter(R, 26, 150):
        col = R.choice(washes); tiled(c, x, y, lambda cc, r=R.uniform(120, 230), col=col: blob(cc, R, r, col, 0.07))
    for x, y in scatter(R, 30, 120):
        col = R.choice(leaves); a = R.uniform(0, 6.28); L = R.uniform(110, 190)
        tiled(c, x, y, lambda cc, a=a, L=L, col=col: (cc.rotate(a), leafy(cc, R, L, col, leaves[0])))
    big = scatter(R, 5, 420)
    for x, y in big:
        f = R.choice(flowers); r = R.uniform(190, 260)
        tiled(c, x, y, lambda cc, r=r, f=f: flower(cc, R, r, f[0], f[1], f[2], 6, 12), 600)
    mids = [p for p in scatter(R, 40, 170) if all(min(abs(p[0]-q[0]),T-abs(p[0]-q[0]))**2+min(abs(p[1]-q[1]),T-abs(p[1]-q[1]))**2 > 300**2 for q in big)][:9]
    for x, y in mids:
        f = R.choice(flowers); r = R.uniform(80, 120)
        tiled(c, x, y, lambda cc, r=r, f=f: flower(cc, R, r, f[0], f[1], f[2], 4, 9))
    for x, y in scatter(R, 14, 150):
        f = R.choice(flowers); r = R.uniform(28, 45)
        tiled(c, x, y, lambda cc, r=r, f=f: flower(cc, R, r, f[0], f[1], centre, 2, 6))
    img = to_np(s); return paper(soften(img, 1.4), R, 3)

def baroque(R, bg, gold, gold2):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    def scroll(cc, sc):
        cc.scale(sc, sc)
        for side in (1, -1):
            cc.save(); cc.scale(side, 1)
            cc.set_line_width(12); cc.set_source_rgba(*hx(gold))
            cc.move_to(0, -230); cc.curve_to(70, -210, 110, -130, 55, -80); cc.curve_to(130, -100, 170, -20, 100, 25)
            cc.curve_to(160, 60, 140, 150, 60, 130); cc.curve_to(70, 190, 30, 230, 0, 250); cc.stroke()
            for (x, y, r) in [(62, -150, 20), (118, -40, 16), (95, 105, 18), (30, 190, 12)]:
                cc.save(); cc.translate(x, y)
                for k in range(5):
                    cc.save(); cc.rotate(k * 1.256); cc.move_to(0, 0); cc.curve_to(r*.5, -r*.6, r*.5, -r*1.4, 0, -r*1.7); cc.curve_to(-r*.5, -r*1.4, -r*.5, -r*.6, 0, 0)
                    cc.set_source_rgba(*hx(gold2)); cc.fill(); cc.restore()
                cc.restore()
            for k in range(7):
                a = -1.2 + k * 0.4; cc.save(); cc.translate(40, -10); cc.rotate(a)
                cc.move_to(0, 0); cc.curve_to(14, -20, 14, -55, 0, -70); cc.curve_to(-14, -55, -14, -20, 0, 0)
                cc.set_source_rgba(*hx(gold, .9)); cc.fill(); cc.restore()

            cc.restore()
        # central palmette
        for k in range(9):
            a = -1.6 + k * 0.4; cc.save(); cc.translate(0, -40); cc.rotate(a)
            cc.move_to(0, 0); cc.curve_to(18, -30, 16, -85, 0, -110); cc.curve_to(-16, -85, -18, -30, 0, 0)
            cc.set_source_rgba(*hx(gold)); cc.fill(); cc.restore()
        cc.arc(0, -40, 26, 0, 6.28); cc.set_source_rgba(*hx(gold2)); cc.fill()
        cc.move_to(-40, 260); cc.line_to(0, 320); cc.line_to(40, 260); cc.close_path(); cc.set_source_rgba(*hx(gold)); cc.fill()
    for (px, py) in [(.25,.25),(.75,.75),(.75,.25),(.25,.75)]:
        tiled(c, T * px, T * py - 20, lambda cc: scroll(cc, 0.95), 600)
    def small(cc):
        for k in range(8):
            cc.save(); cc.rotate(k * .785); cc.move_to(0, 0); cc.curve_to(10, -12, 10, -34, 0, -44); cc.curve_to(-10, -34, -10, -12, 0, 0)
            cc.set_source_rgba(*hx(gold2, .85)); cc.fill(); cc.restore()
        cc.arc(0, 0, 9, 0, 6.28); cc.set_source_rgba(*hx(gold)); cc.fill()
    for (px, py) in [(.5,.5),(0,0),(.5,0),(0,.5)]:
        tiled(c, T * px, T * py, lambda cc: (cc.scale(1.6,1.6), small(cc)))
    def curl(cc):
        cc.rotate(R.uniform(0, 6.28)); cc.move_to(0, 0)
        for i in range(40):
            t = i / 39 * 2.6 * math.pi; rr = 4 + t * 5.5
            cc.line_to(math.cos(t) * rr, math.sin(t) * rr)
        cc.set_source_rgba(*hx(gold, .85)); cc.set_line_width(4); cc.stroke()
        cc.move_to(46, 0); cc.curve_to(70, -20, 90, -10, 110, -30); cc.stroke()
    for x, y in scatter(R, 34, 120):
        tiled(c, x, y, curl)
    for x, y in scatter(R, 140, 45):
        tiled(c, x, y, lambda cc: (cc.arc(0, 0, 3.5, 0, 6.28), cc.set_source_rgba(*hx(gold2, .8)), cc.fill()))
    img = to_np(s); return paper(soften(img, .8), R, 2)

def indigo(R, bg, blues, gold):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    for x, y in scatter(R, 18, 190):
        col = R.choice(blues); tiled(c, x, y, lambda cc, r=R.uniform(150, 260), col=col: blob(cc, R, r, col, 0.12))
    for x, y in scatter(R, 12, 230):
        col = R.choice(blues); a = R.uniform(0, 6.28)
        tiled(c, x, y, lambda cc, a=a, col=col: (cc.rotate(a), leafy(cc, R, R.uniform(160, 240), col, blues[0])))
    for x, y in scatter(R, 14, 220):
        a = R.uniform(0, 6.28)
        def vine(cc, a=a):
            cc.rotate(a); cc.move_to(0, 0); cc.curve_to(60, -40, 120, 30, 200, -10)
            cc.set_source_rgba(*hx(gold, .75)); cc.set_line_width(2.5); cc.stroke()
            for t in (.3, .6, .9):
                cc.save(); cc.translate(200 * t, -10 * t + math.sin(t * 6) * 15); cc.rotate(-.6)
                cc.move_to(0, 0); cc.curve_to(8, -10, 8, -24, 0, -30); cc.curve_to(-8, -24, -8, -10, 0, 0)
                cc.set_source_rgba(*hx(gold, .7)); cc.fill(); cc.restore()
        tiled(c, x, y, vine)
    img = to_np(s); return paper(soften(img, 5.0), R, 3)

DESIGNS = [
 ('Watercolor Garden – Emerald Blush', 'watercolor-garden-emerald-blush', 11, lambda R: garden(R, '#eef0e8', ['#123f31', '#1f5a46', '#2f7a5e', '#5f8a76'], ['#1e5641', '#2c6e55', '#4f8a6e'], [('#f2c9cf', '#f7dde0', '#d98f9b'), ('#e9b7c2', '#f4d3da', '#b88aa8')], '#c99a4a')),
 ('Royal Baroque – Navy Gold', 'royal-baroque-navy-gold', 12, lambda R: baroque(R, '#131d3b', '#c9a04a', '#e6c77a')),
 ('Blush Watercolor Peony', 'blush-watercolor-peony', 13, lambda R: garden(R, '#f6e4df', ['#e8b4a6', '#d98a85', '#f0cbbf', '#c79a6a'], ['#9e8a5a', '#b89a6a', '#8a7a5a'], [('#c8546a', '#e38c8f', '#9a2f4a'), ('#e07a6a', '#f2a890', '#b5543f'), ('#d9a24a', '#ecc77f', '#a86f2a')], '#7a2a3a')),
 ('Grand Peony – Magenta Ivory', 'grand-peony-magenta-ivory', 14, lambda R: garden(R, '#f3eadb', ['#e7dcc5', '#d8c9ab', '#cbbd9a'], ['#6b6a3e', '#7f7a4a', '#9a8c5e'], [('#8e1a4a', '#b8306a', '#5e0f30'), ('#a52458', '#cf5a86', '#6a1236'), ('#c24a78', '#e486a8', '#7a1a44')], '#e0b04a')),
 ('Indigo Watercolor – Blue Ivory', 'indigo-watercolor-blue-ivory', 15, lambda R: indigo(R, '#f1efe8', ['#2c4f86', '#4a73ad', '#7f9fc9', '#a9bfdc'], '#b8913f')),
 ('Rose Meadow – Coral Lilac', 'rose-meadow-coral-lilac', 16, lambda R: garden(R, '#f7e7df', ['#f0c4b4', '#e9b9c9', '#c9d6b0'], ['#6f9a5a', '#88ad6a', '#5e8a52'], [('#ec7a62', '#f6a88f', '#c4483a'), ('#a98bd0', '#c9b4e6', '#7a5aa8'), ('#f09ab0', '#f8c4d0', '#c85a78'), ('#f2b84a', '#f8d68a', '#c8862a')], '#c4483a')),
]

# ---------- collection 2: 50 more couture prints ----------
def mix(c, t, f):
    a = [int(c[i:i+2], 16) for i in (1, 3, 5)]; b = [int(t[i:i+2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(x + (y - x) * f):02x}' for x, y in zip(a, b))
def fl(c): return (c, mix(c, '#ffffff', .35), mix(c, '#000000', .35))
GARDEN2 = [ # name, bg, wash, leaf, flower colours, centre
 ('Midnight Peony – Noir Rose', '#15121a', '#3a2a3e', '#2f4a3a', ['#c2185b', '#e57399', '#f2b3c6'], '#e8c06a'),
 ('Black Garden – Crimson', '#101010', '#2a1a1a', '#2e4434', ['#b3122e', '#d9475f', '#f0a0a8'], '#d4af37'),
 ('Ivory Bloom – Sage Gold', '#f7f3ea', '#e4dcc8', '#7f9b78', ['#e8b4a6', '#d9a24a', '#f2d4c8'], '#b08d57'),
 ('Lilac Dream – Plum', '#f3eef8', '#ddd0ea', '#8aa08a', ['#9b6fc3', '#c8a2e0', '#6a3d8f'], '#e0b04a'),
 ('Coral Reef Garden', '#fdf0ea', '#f7d2c4', '#6f9a7a', ['#f2694f', '#f7a072', '#e94f6b'], '#8a2b2b'),
 ('Champagne Rose', '#f6ecdf', '#eadbc6', '#9aa58b', ['#d6a7a1', '#e7c4b4', '#b8857a'], '#a8823c'),
 ('Emerald Night – Gold Bloom', '#0d2e26', '#164638', '#2f7a5e', ['#e8c06a', '#f2dca0', '#c98f3a'], '#7a2a3a'),
 ('Sapphire Garden', '#0f1f4a', '#1c3270', '#3c6a8a', ['#7fa8e8', '#c9d8f2', '#e8b4c8'], '#e6c77a'),
 ('Burgundy Velvet Bloom', '#3a0d1c', '#5a1a2e', '#4d5e3a', ['#d65a7a', '#f2a0b4', '#e8c06a'], '#f2e6d0'),
 ('Sunset Tropic', '#fff1e0', '#fbd8b4', '#3f8a5a', ['#ff6f3c', '#ffb347', '#e94f6b'], '#7a2a1a'),
 ('Powder Blue Blossom', '#eef4fa', '#d4e3f0', '#8aa6a0', ['#7a9cc6', '#f2b8c6', '#c9d8f2'], '#c9a227'),
 ('Fuchsia Fiesta', '#fff3f8', '#fbd3e6', '#4f8a5a', ['#d81b78', '#ff7ab6', '#ffb347'], '#5e0f30'),
 ('Olive Grove Bloom', '#f1ede0', '#dcd6bc', '#6b7a3a', ['#c9962b', '#e8b4a6', '#a8572e'], '#4f3a1a'),
 ('Mauve Romance', '#f4e8ec', '#e3cbd4', '#8a9a80', ['#a8637e', '#d39ab0', '#7a3a58'], '#d4af37'),
 ('Peach Chiffon', '#fff4ec', '#fde0cc', '#9ab08a', ['#f5a07a', '#f8c8a8', '#e07a7a'], '#b5543f'),
 ('Teal Lagoon Florals', '#e8f4f2', '#c8e4e0', '#2f7a72', ['#0f7c7a', '#f28a73', '#f6c6a8'], '#1a3a3a'),
 ('Ruby Garden – Cream', '#faf3e6', '#efe0c4', '#5f7a4a', ['#9b1b30', '#cf3a52', '#e8a0a8'], '#d4af37'),
 ('Lavender Fields', '#f6f2fb', '#e2d8f2', '#7a9a6a', ['#8a6bc8', '#b8a0e8', '#e8c6f2'], '#f2c84a'),
 ('Marigold Bloom', '#fdf6e4', '#f6e2b0', '#6a8a3a', ['#f0a020', '#e86a20', '#f6d06a'], '#7a3a10'),
 ('Navy Blossom – Blush', '#14213d', '#22325a', '#3f6a6a', ['#f4b6c2', '#f8d4dc', '#e88aa0'], '#e6c77a'),
 ('Wine & Gold Peony', '#2a0a14', '#44121f', '#3e4a2a', ['#8e1a4a', '#c43a6a', '#e8c06a'], '#f2e6d0'),
 ('Mint Garden Party', '#eefaf4', '#cdeedd', '#3e8f6a', ['#f28aa0', '#f6c06a', '#8ac8e8'], '#c4483a'),
 ('Rose Quartz Bloom', '#fbeff0', '#f3d6da', '#9aa890', ['#e8a0b0', '#f6c8d2', '#c87890'], '#b08d57'),
 ('Copper Autumn', '#f5e8da', '#e8cfb2', '#7a6a3a', ['#b8592e', '#d98a4a', '#8a2b2b'], '#3a2a10'),
 ('Hydrangea Blue', '#f2f6fb', '#d8e4f2', '#6f9a7a', ['#5a7ac8', '#8aa8e0', '#b8a0e0'], '#f2e6d0'),
 ('Poppy Meadow', '#fbf6ea', '#efe4c8', '#5f8a4a', ['#e0301e', '#f26a4f', '#1a1a1a'], '#1a1a1a'),
 ('Orchid Luxe', '#2a1236', '#43205a', '#3f5a4a', ['#d070c8', '#f0a8e8', '#f2d06a'], '#f8f0e0'),
 ('Blush & Navy Garden', '#fbe9ea', '#f2d0d2', '#3c4f6a', ['#1f3a6a', '#4f73a8', '#e88aa0'], '#c9a227'),
 ('Golden Hour Florals', '#fbf0d8', '#f2dca8', '#8a8a3a', ['#e8a03a', '#d86a4a', '#f2c8a0'], '#6a3a1a'),
 ('Ivory Noir Roses', '#f5f1ea', '#e2dbcf', '#3a3a3a', ['#1a1a1a', '#5a5a5a', '#b8b8b8'], '#c9a227'),
]
BAROQUE2 = [
 ('Royal Baroque – Black Gold', '#0e0e10', '#c9a04a', '#e6c77a'),
 ('Royal Baroque – Emerald Gold', '#0d3d30', '#c9a04a', '#e6c77a'),
 ('Royal Baroque – Burgundy Gold', '#4a0f1e', '#c9a04a', '#ecd08a'),
 ('Royal Baroque – Ivory Gold', '#f6efe0', '#a8822c', '#c9a04a'),
 ('Royal Baroque – Blush Rose Gold', '#f4dcd6', '#b76e79', '#d4a0a0'),
 ('Royal Baroque – Sapphire Silver', '#0d2a6b', '#c9ced8', '#eef0f4'),
 ('Royal Baroque – Plum Gold', '#3a1d40', '#d4af37', '#f1d47a'),
 ('Royal Baroque – Teal Copper', '#0f4b52', '#c87941', '#e3a26b'),
 ('Royal Baroque – Black Silver', '#121212', '#b8bcc4', '#e6e8ec'),
 ('Royal Baroque – Champagne Navy', '#efe4cc', '#14213d', '#2c3e66'),
]
INDIGO2 = [
 ('Watercolor Wash – Blush Mauve', '#f8eef0', ['#c87890', '#e0a8b8', '#a85878', '#f2ccd6'], '#b08d57'),
 ('Watercolor Wash – Sage Mist', '#f0f2ea', ['#6f8a6a', '#9ab08a', '#c4d0b4', '#4f6a4a'], '#b08d57'),
 ('Watercolor Wash – Lilac Haze', '#f5f1f8', ['#8a6bc8', '#b8a0e0', '#d8c8ee', '#6a4aa8'], '#c9a227'),
 ('Watercolor Wash – Teal Sea', '#eef6f5', ['#1f7a78', '#4fa8a0', '#8ac8c0', '#145a58'], '#c9a227'),
 ('Watercolor Wash – Terracotta', '#f8efe6', ['#c0603d', '#e08a5f', '#f0b896', '#8a3a20'], '#6b3b26'),
 ('Watercolor Wash – Ink Black', '#f4f2ee', ['#1a1a1a', '#4a4a4a', '#8a8a8a', '#2a2a2a'], '#c9a227'),
 ('Watercolor Wash – Emerald', '#eef5f0', ['#0d5a40', '#2f8a6b', '#7ab89a', '#0a3d2c'], '#d4af37'),
 ('Watercolor Wash – Ruby', '#faf0f0', ['#9b1b30', '#cf3a52', '#e88a98', '#6a0f20'], '#d4af37'),
 ('Watercolor Wash – Golden Sand', '#faf4e6', ['#c9962b', '#e3bd5b', '#f0d898', '#8a6a1a'], '#6a4a1a'),
 ('Watercolor Wash – Midnight', '#e8ecf4', ['#14213d', '#2c3e66', '#5a6a8a', '#0a1428'], '#e6c77a'),
]
def slug(t): 
    import re; return re.sub(r'[^a-z0-9]+', '-', t.lower().replace('&', 'and')).strip('-')
for _i, _d in enumerate(GARDEN2):
    DESIGNS.append((_d[0], slug(_d[0]), 100 + _i, (lambda bg, wc, leaf, cols, centre: lambda R: garden(R, bg, [wc, mix(wc, bg, .4), mix(wc, '#ffffff', .2)], [leaf, mix(leaf, '#ffffff', .25), mix(leaf, '#000000', .2)], [fl(c) for c in cols], centre))(*_d[1:])))
for _i, (_t, _bg, _g1, _g2) in enumerate(BAROQUE2):
    DESIGNS.append((_t, slug(_t), 200 + _i, (lambda bg, g1, g2: lambda R: baroque(R, bg, g1, g2))(_bg, _g1, _g2)))
for _i, (_t, _bg, _bl, _go) in enumerate(INDIGO2):
    DESIGNS.append((_t, slug(_t), 300 + _i, (lambda bg, blues, gold: lambda R: indigo(R, bg, blues, gold))(_bg, _bl, _go)))

def save(s, tile):
    rgb = cv2.cvtColor(tile, cv2.COLOR_BGRA2BGR) if tile.shape[2] == 4 else tile
    big = np.tile(rgb, (SIZE // T + 1, SIZE // T + 1, 1))[:SIZE, :SIZE]
    cv2.imwrite(f'{OUT}/{s}.jpg', big, [cv2.IMWRITE_JPEG_QUALITY, 84])
    sm = cv2.resize(rgb, (T * 3 // 8, T * 3 // 8), interpolation=cv2.INTER_AREA)
    tie = np.tile(sm, (8250 // sm.shape[0] + 1, 750 // sm.shape[1] + 1, 1))[:8250, :750]
    cv2.imwrite(f'{OUT}/{s}-tie.jpg', tie, [cv2.IMWRITE_JPEG_QUALITY, 84])
    cv2.imwrite(f'/tmp/couture-{s}.jpg', cv2.resize(rgb, (600, 600), interpolation=cv2.INTER_AREA))

if __name__ == '__main__':
    only = sys.argv[1:]
    L = json.load(open('content/pod_aop.json')); have = {d['s'] for d in L}
    for t, s, seed, fn in DESIGNS:
        if only and s not in only: continue
        tile = fn(random.Random(seed)); save(s, tile)
        if s not in have:
            L.append({"s": s, "t": t, "d": f"An original painterly {t.split(' – ')[0].lower()} print, made for evening gowns, weddings and special events. Designed by Findly.", "tags": ["evening dress", "couture print", "wedding guest", "event"], "k": "fashion"})
        print('ok', s)
    json.dump(L, open('content/pod_aop.json', 'w'), ensure_ascii=False, indent=0)
