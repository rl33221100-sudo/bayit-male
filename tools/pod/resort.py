# Resort / vacation prints: 5 families x 5 palettes = 25 seamless designs (tag "resort print").
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(__file__))
import couture as C
from couture import T, hx, surf, to_np, tiled, wash, paper, soften, scatter, leafy, flower
import numpy as np, cv2

def monstera(ctx, R, L, col, vein):
    def p(c):
        c.move_to(0, 0)
        for s in (1, -1):
            c.move_to(0, 0); c.curve_to(s*L*.55, -L*.1, s*L*.6, -L*.75, 0, -L)
        c.close_path()
    ctx.save()
    def leaf(c):
        c.move_to(0, 0); c.curve_to(L*.6, -L*.05, L*.65, -L*.8, 0, -L); c.curve_to(-L*.65, -L*.8, -L*.6, -L*.05, 0, 0); c.close_path()
    C.wash(ctx, leaf, col, 3, .45, .5, R)
    # splits
    ctx.set_source_rgba(1, 1, 1, 0)
    ctx.set_line_width(L*.05); ctx.set_source_rgba(*hx(vein, .55))
    ctx.move_to(0, -L*.05); ctx.line_to(0, -L*.95); ctx.stroke()
    for k in range(1, 6):
        y = -L*k/6.2
        for s in (1, -1):
            ctx.move_to(0, y); ctx.line_to(s*L*.5*math.sin(k/6*math.pi)+s*8, y-L*.12); ctx.stroke()
    ctx.restore()

def palm(ctx, R, L, col, vein):
    ctx.set_source_rgba(*hx(vein, .7)); ctx.set_line_width(4)
    ctx.move_to(0, 0); ctx.curve_to(L*.1, -L*.4, L*.05, -L*.7, 0, -L); ctx.stroke()
    for k in range(14):
        t = .1 + k*.065; y = -L*t
        for s in (1, -1):
            ctx.save(); ctx.translate(0, y); ctx.rotate(s*(1.0-.5*t))
            def f(c, l=L*.38*(1-.5*t)):
                c.move_to(0, 0); c.curve_to(l*.2, -l*.15, l*.6, -l*.15, l, 0); c.curve_to(l*.6, l*.12, l*.2, l*.12, 0, 0); c.close_path()
            ctx.scale(s, 1); C.wash(ctx, f, col, 2, .5, .4, R); ctx.restore()

def hibiscus(ctx, R, r, c1, c2, c3):
    for i in range(5):
        a = i*2*math.pi/5
        ctx.save(); ctx.rotate(a)
        def p(c):
            c.move_to(0, 0); c.curve_to(r*.7, -r*.2, r*.9, -r*1.0, 0, -r*1.05); c.curve_to(-r*.9, -r*1.0, -r*.7, -r*.2, 0, 0); c.close_path()
        C.wash(ctx, p, c1, 3, .35, .4, R)
        ctx.restore()
    g = 0
    ctx.arc(0, 0, r*.25, 0, 6.28); ctx.set_source_rgba(*hx(c3, .8)); ctx.fill()
    ctx.set_source_rgba(*hx(c2, .95)); ctx.set_line_width(5)
    ctx.move_to(0, 0); ctx.curve_to(r*.2, -r*.3, r*.35, -r*.6, r*.5, -r*.85); ctx.stroke()
    for k in range(6):
        ctx.arc(r*.5+R.uniform(-8, 8), -r*.85+R.uniform(-8, 8), 5, 0, 6.28); ctx.fill()

def lemon(ctx, R, r, col, leafc):
    ctx.save(); ctx.rotate(R.uniform(-.5, .5))
    for s in (1, -1):
        ctx.save(); ctx.translate(s*r*.3, -r*.75); ctx.rotate(s*.9); C.leafy(ctx, R, r*1.1, leafc); ctx.restore()
    def p(c):
        c.move_to(-r*1.1, 0); c.curve_to(-r*1.0, -r*.75, r*1.0, -r*.75, r*1.1, 0); c.curve_to(r*1.0, r*.75, -r*1.0, r*.75, -r*1.1, 0); c.close_path()
    C.wash(ctx, p, col, 4, .45, .5, R)
    ctx.arc(r*.35, -r*.25, r*.18, 0, 6.28); ctx.set_source_rgba(1, 1, 1, .35); ctx.fill()
    ctx.restore()

def tile(ctx, S, c1, c2, c3):
    # azulejo star-flower tile of size S centered at 0,0
    ctx.save()
    ctx.set_source_rgba(*hx(c1)); ctx.set_line_width(S*.02)
    ctx.rectangle(-S/2, -S/2, S, S); ctx.stroke()
    for k in range(8):
        ctx.save(); ctx.rotate(k*math.pi/4)
        ctx.move_to(0, 0); ctx.curve_to(S*.08, -S*.12, S*.06, -S*.3, 0, -S*.38); ctx.curve_to(-S*.06, -S*.3, -S*.08, -S*.12, 0, 0)
        ctx.set_source_rgba(*hx(c1 if k % 2 == 0 else c2, .9)); ctx.fill(); ctx.restore()
    ctx.arc(0, 0, S*.08, 0, 6.28); ctx.set_source_rgba(*hx(c3)); ctx.fill()
    for cx, cy in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
        ctx.save(); ctx.translate(cx*S, cy*S)
        for k in range(4):
            ctx.save(); ctx.rotate(k*math.pi/2+math.pi/4)
            ctx.move_to(0, 0); ctx.curve_to(S*.05, -S*.07, S*.04, -S*.15, 0, -S*.18); ctx.curve_to(-S*.04, -S*.15, -S*.05, -S*.07, 0, 0)
            ctx.set_source_rgba(*hx(c2, .9)); ctx.fill(); ctx.restore()
        ctx.restore()
    ctx.restore()

def shell(ctx, R, r, col, dark):
    def p(c):
        c.move_to(0, r*.6); c.curve_to(-r*1.1, r*.1, -r*.9, -r*1.0, 0, -r); c.curve_to(r*.9, -r*1.0, r*1.1, r*.1, 0, r*.6); c.close_path()
    C.wash(ctx, p, col, 3, .45, .5, R)
    ctx.set_source_rgba(*hx(dark, .5)); ctx.set_line_width(2.5)
    for k in range(-3, 4):
        ctx.move_to(0, r*.55); ctx.line_to(k*r*.22, -r*.85); ctx.stroke()

def F_tropical(R, bg, leaves, vein, accent):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    for x, y in scatter(R, 9, 300):
        col = R.choice(leaves); a = R.uniform(0, 6.28); L = R.uniform(260, 380); kind = R.random()
        tiled(c, x, y, lambda cc, a=a, L=L, col=col, kind=kind: (cc.rotate(a), (monstera if kind < .5 else palm)(cc, R, L, col, vein)), 500)
    for x, y in scatter(R, 30, 90):
        tiled(c, x, y, lambda cc: (cc.arc(0, 0, R.uniform(5, 10), 0, 6.28), cc.set_source_rgba(*hx(accent, .8)), cc.fill()))
    return paper(soften(to_np(s), 1.0), R, 3)

def F_hibiscus(R, bg, cols, leafc, centre):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    for x, y in scatter(R, 16, 200):
        a = R.uniform(0, 6.28); L = R.uniform(140, 220)
        tiled(c, x, y, lambda cc, a=a, L=L: (cc.rotate(a), monstera(cc, R, L, leafc, leafc)), 400)
    for x, y in scatter(R, 9, 300):
        col = R.choice(cols); r = R.uniform(110, 160); a = R.uniform(0, 6.28)
        tiled(c, x, y, lambda cc, r=r, col=col, a=a: (cc.rotate(a), hibiscus(cc, R, r, col, '#f6e27a', centre)), 400)
    return paper(soften(to_np(s), 1.0), R, 3)

def F_citrus(R, bg, fruit, leafc, accent):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    for x, y in scatter(R, 14, 240):
        col = R.choice(fruit); r = R.uniform(70, 100)
        tiled(c, x, y, lambda cc, r=r, col=col: lemon(cc, R, r, col, leafc), 400)
    for x, y in scatter(R, 40, 80):
        tiled(c, x, y, lambda cc: (cc.arc(0, 0, R.uniform(4, 8), 0, 6.28), cc.set_source_rgba(*hx(accent, .7)), cc.fill()))
    return paper(soften(to_np(s), .9), R, 3)

def F_tile(R, bg, c1, c2, c3):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    S = T/4
    for i in range(4):
        for j in range(4):
            tiled(c, S*(i+.5), S*(j+.5), lambda cc: tile(cc, S, c1, c2, c3), 300)
    return paper(soften(to_np(s), .7), R, 4)

def F_ocean(R, bg, waves, shellc, dark):
    s, c = surf(); c.set_source_rgba(*hx(bg)); c.paint()
    for k in range(8):
        y0 = k*T/8; col = waves[k % len(waves)]
        c.move_to(0, y0)
        for x in range(0, T+1, 10): c.line_to(x, y0+22*math.sin(x/T*2*math.pi*3+k))
        c.line_to(T, y0+60); 
        for x in range(T, -1, -10): c.line_to(x, y0+60+22*math.sin(x/T*2*math.pi*3+k))
        c.close_path(); c.set_source_rgba(*hx(col, .35)); c.fill()
    for x, y in scatter(R, 14, 230):
        a = R.uniform(-.6, .6); r = R.uniform(60, 90)
        tiled(c, x, y, lambda cc, a=a, r=r: (cc.rotate(a), shell(cc, R, r, shellc, dark)), 300)
    return paper(soften(to_np(s), .9), R, 3)

FAM = [
 ('Tropical Leaves', F_tropical, [
   ('Cream Jungle', ('#f6f0e2', ['#2f7a4f', '#4f9a5a', '#1f5a3a'], '#123a26', '#e8a34a')),
   ('Navy Palms', ('#13223f', ['#2f8a5f', '#5fb07a', '#1f6a4a'], '#0c2a1c', '#f2c86a')),
   ('Coral Jungle', ('#f7d9cc', ['#2f7a5f', '#3f9a6a', '#e86f5a'], '#1a3a2a', '#ffffff')),
   ('Black Tropic', ('#111311', ['#2f8a4f', '#4fb06a', '#7ac88a'], '#0a1a10', '#e8c06a')),
   ('Sand & Sage', ('#efe4cf', ['#8aa07a', '#a8b88f', '#6f8a5f'], '#4f6a4a', '#c9963a'))]),
 ('Hibiscus', F_hibiscus, [
   ('Red Paradise', ('#fff4ea', ['#e0302e', '#f2604a'], '#3f8a5a', '#8a1020')),
   ('Pink Lagoon', ('#e6f6f4', ['#f06aa0', '#f9a0c0'], '#2f8a7a', '#a01a50')),
   ('Sunset Hibiscus', ('#fde6c8', ['#ff7a3c', '#ffb050', '#e84f6a'], '#4f8a3a', '#8a2a10')),
   ('Midnight Hibiscus', ('#141a30', ['#f05a8a', '#ffb0c8'], '#2f6a5a', '#f2c86a')),
   ('Aqua Bloom', ('#d8f2f2', ['#ffffff', '#f6c0d0'], '#1f8a8a', '#f0a030'))]),
 ('Citrus Grove', F_citrus, [
   ('Amalfi Lemons', ('#eaf2fb', ['#f5d23a', '#f8e070'], '#3f7a3a', '#2a5aa8')),
   ('Orange Blossom', ('#fff8ee', ['#f59a2a', '#f8b84a'], '#4f8a3a', '#ffffff')),
   ('Lemon on Navy', ('#14213d', ['#f5d23a', '#f8e070'], '#4f9a4a', '#ffffff')),
   ('Pink Grapefruit', ('#fbe8e6', ['#f27a6a', '#f8a090', '#f5c040'], '#5f8a4a', '#d84a4a')),
   ('Lime Fresh', ('#f2f8e6', ['#8ac83a', '#b0dc5a', '#f5d23a'], '#3f7a2a', '#2a7a5a'))]),
 ('Mediterranean Tile', F_tile, [
   ('Santorini Blue', ('#f8f6f0', '#1f4f9a', '#4f8ad0', '#f2c040')),
   ('Terracotta Villa', ('#f6ece0', '#b8592e', '#d98a4a', '#2a5a6a')),
   ('Olive Riviera', ('#f4f2e6', '#5f7a3a', '#a8b86a', '#c9963a')),
   ('Majorelle', ('#1f3fa8', '#f5d23a', '#ffffff', '#f27a3a')),
   ('Emerald Tile', ('#eef6f0', '#0d5a40', '#3fa87a', '#d4af37'))]),
 ('Ocean Shells', F_ocean, [
   ('Aegean Waves', ('#f4f8fb', ['#2a6aa8', '#4f9ad0', '#8ac0e8'], '#f2c8b0', '#b0705a')),
   ('Coral Reef', ('#fff2ec', ['#f27a6a', '#f8a890'], '#f5d0b0', '#a85a4a')),
   ('Navy Sea', ('#13223f', ['#2a5aa8', '#4f8ad0'], '#f4e4d0', '#c9963a')),
   ('Mint Shore', ('#eaf8f2', ['#4fb0a0', '#8ad0c0'], '#f6d8c8', '#8a6a5a')),
   ('Golden Sand', ('#f8eedc', ['#d8b070', '#e8c890'], '#ffffff', '#a8824a'))]),
]

if __name__ == '__main__':
    L = json.load(open('content/pod_aop.json')); have = {d['s'] for d in L}
    n = 0
    for fi, (fam, fn, pals) in enumerate(FAM):
        for pi, (pname, args) in enumerate(pals):
            t = f'{fam} – {pname}'; s = C.slug(t)
            tile_ = fn(random.Random(500 + fi*10 + pi), *args); C.save(s, tile_)
            if s not in have:
                L.append({"s": s, "t": t, "d": f"An original {fam.lower()} resort print in {pname.lower()} tones – made for vacation, beach days and summer evenings. Designed by Findly.", "tags": ["resort print", "vacation", "summer", "beach"], "k": "fashion"})
            n += 1; print('ok', s)
    json.dump(L, open('content/pod_aop.json', 'w'), ensure_ascii=False, indent=0)
