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
