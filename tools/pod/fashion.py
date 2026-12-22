# Elaborate seamless fashion prints: 10 families x 20 palettes = 200 original designs.
# Usage: python3 tools/pod/fashion.py N   -> renders the next N designs not yet in content/pod_aop.json
import cairosvg, io, os, sys, json, math, random
from PIL import Image
OUT='public/pod-aop'; T=1000; SIZE=4000
PAL=[ # name, bg, bg2, main, main2, accent, leaf
 ('Burgundy Gold','#4a0f1e','#6b1a2c','#b8323f','#e06a6f','#d4af37','#7a8f5a'),
 ('Sage Blush','#eef2ea','#dfe7da','#e8a8b0','#f6cfd3','#b08d57','#7f9b78'),
 ('Navy Champagne','#0f1d36','#1c2e52','#e8d9b5','#c9b48a','#d4af37','#5f7a8c'),
 ('Emerald Ivory','#0d4d3d','#136b55','#f3ead6','#d9c8a2','#d4af37','#2f8a6b'),
 ('Dusty Rose','#f4e3df','#ead0ca','#c47b86','#e2a7ae','#8c5e58','#9aa58b'),
 ('Black Gold','#0e0e10','#1d1c22','#d4af37','#f1d47a','#ffffff','#5a5a5a'),
 ('Ivory Silver','#f8f5ef','#ece7dc','#a7adb6','#cfd4da','#7d8590','#b9c2b0'),
 ('Terracotta Sand','#f1e2cf','#e6cfb2','#c0603d','#e08a5f','#6b3b26','#8a8f5a'),
 ('Plum Lilac','#3a1d40','#552b5e','#c7a2d6','#e4cdee','#d4af37','#7b8f6a'),
 ('Teal Coral','#0f4b52','#156770','#ff8a73','#ffb3a1','#f6e3c5','#4fa39b'),
 ('Midnight Silver','#121726','#1f2740','#c9ced8','#8e97a8','#e6e9ef','#4a5a72'),
 ('Mustard Olive','#f5ecd3','#ead9ab','#c9962b','#e3bd5b','#4f5a2a','#6f7d3a'),
 ('Wine Peony','#f9ecef','#f1d6dd','#8d1c3d','#c4486c','#3f6b4f','#5e8a65'),
 ('Ocean Blue','#e6f0f6','#cfe2ee','#1f5c8c','#4f8fc0','#c9a227','#5f9e9a'),
 ('Forest Copper','#1f3a2c','#2c513e','#c87941','#e3a26b','#f2e6d0','#6d9a6a'),
 ('Lavender Cream','#f6f1fa','#e9e0f3','#8f73b8','#b9a3d8','#d4af37','#86a08a'),
 ('Cherry Noir','#14090c','#2a1016','#c8102e','#ee4d5f','#f4d5d9','#3e5b3f'),
 ('Mint Peach','#eaf7f1','#d3efe3','#f2a27d','#f8c4a8','#3e8f78','#6cb59c'),
 ('Sapphire Gold','#0d2a6b','#163a8c','#f1d47a','#d4af37','#ffffff','#4b73c2'),
 ('Rose Gold Blush','#fbeee9','#f4dcd3','#b76e79','#e0a3a9','#c9a227','#a0ad93'),
]
R=random.Random()
def wrap(parts):  # parts: list of (x,y,svgfrag-fn) placed at 9 offsets for seamless tiling
    out=''
    for x,y,fn in parts:
        for dx in (-T,0,T):
            for dy in (-T,0,T):
                if -300<x+dx<T+300 and -300<y+dy<T+300: out+=fn(x+dx,y+dy)
    return out
def grad(id,c1,c2,radial=True):
    return (f'<radialGradient id="{id}"><stop offset="0" stop-color="{c2}"/><stop offset="1" stop-color="{c1}"/></radialGradient>' if radial else
            f'<linearGradient id="{id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient>')
def leaf(x,y,a,s,c,op=1):
    return f'<path transform="translate({x:.0f},{y:.0f}) rotate({a:.0f}) scale({s:.2f})" d="M0 0 C30 -40,90 -40,130 0 C90 40,30 40,0 0Z" fill="{c}" opacity="{op}"/><path transform="translate({x:.0f},{y:.0f}) rotate({a:.0f}) scale({s:.2f})" d="M5 0 L120 0" stroke="#00000022" stroke-width="3"/>'
# ---- families ----
def peony(p):
    n,bg,bg2,m,m2,ac,lf=p; d=grad('g1',m,m2)+grad('bg',bg,bg2,False)
    pts=[(R.randrange(T),R.randrange(T)) for _ in range(7)]
    def flower(x,y,r):
        s=''.join(leaf(x,y,a,r/90,lf,0.9) for a in (R.randrange(360),R.randrange(360),R.randrange(360)))
        for k,rr in enumerate((r,r*0.78,r*0.56,r*0.34)):
            for i in range(7 if k<3 else 5):
                a=i*360/(7 if k<3 else 5)+k*20
                s+=f'<ellipse cx="{x+math.cos(math.radians(a))*rr*0.45:.0f}" cy="{y+math.sin(math.radians(a))*rr*0.45:.0f}" rx="{rr*0.55:.0f}" ry="{rr*0.38:.0f}" transform="rotate({a:.0f} {x+math.cos(math.radians(a))*rr*0.45:.0f} {y+math.sin(math.radians(a))*rr*0.45:.0f})" fill="url(#g1)" stroke="{bg}" stroke-width="3" opacity="0.95"/>'
        return s+f'<circle cx="{x}" cy="{y}" r="{r*0.12:.0f}" fill="{ac}"/>'
    parts=[(x,y,(lambda r:lambda X,Y: flower(X,Y,r))(R.randrange(90,150))) for x,y in pts]
    parts+=[(R.randrange(T),R.randrange(T),lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="6" fill="{ac}"/>') for _ in range(25)]
    return d,bg,wrap(parts)
def damask(p):
    n,bg,bg2,m,m2,ac,lf=p; d=grad('bg',bg,bg2,False)
    def motif(x,y,s):
        half=f'<path d="M0 -150 C60 -130,80 -60,40 -20 C90 -40,120 20,70 60 C110 80,90 140,30 120 C40 160,10 190,0 200" fill="none" stroke="{m}" stroke-width="10"/><circle cx="55" cy="-75" r="14" fill="{ac}"/><path d="M0 -60 C30 -40,30 0,0 20" fill="none" stroke="{ac}" stroke-width="8"/><ellipse cx="45" cy="95" rx="22" ry="12" fill="{m2}"/>'
        return f'<g transform="translate({x},{y}) scale({s})">{half}<g transform="scale(-1,1)">{half}</g><circle cy="-170" r="18" fill="{ac}"/><path d="M-30 210 L0 250 L30 210Z" fill="{m}"/></g>'
    return d,bg,wrap([(250,250,lambda X,Y: motif(X,Y,1.1)),(750,750,lambda X,Y: motif(X,Y,1.1)),(750,250,lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="10" fill="{ac}"/>'),(250,750,lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="10" fill="{ac}"/>')])
def paisley(p):
    n,bg,bg2,m,m2,ac,lf=p; d=''
    def pz(x,y,a,sc):
        body="M0 130 C-80 130,-105 30,-55 -35 C-15 -85,55 -95,45 -160 C120 -100,110 70,0 130Z"
        inner="M0 95 C-50 95,-70 30,-35 -20 C-5 -55,35 -65,35 -105 C80 -60,70 50,0 95Z"
        dots=''.join(f'<circle cx="{-20+35*math.cos(t):.0f}" cy="{30+35*math.sin(t):.0f}" r="8" fill="{ac}"/>' for t in [i*0.785 for i in range(8)])
        return f'<g transform="translate({x},{y}) rotate({a}) scale({sc})"><path d="{body}" fill="{m}" stroke="{ac}" stroke-width="7"/><path d="{inner}" fill="{m2}"/><circle cx="-20" cy="30" r="22" fill="{bg}"/>{dots}<path d="M45 -160 C60 -185,80 -190,95 -180" stroke="{ac}" stroke-width="6" fill="none"/></g>'
    parts=[(x,y,(lambda a,sc:lambda X,Y: pz(X,Y,a,sc))(a,sc)) for x,y,a,sc in [(200,230,-25,1.0),(700,180,35,0.85),(470,620,165,1.05),(880,760,-70,0.8),(140,820,95,0.85)]]
    parts+=[(R.randrange(T),R.randrange(T),(lambda a:lambda X,Y: leaf(X,Y,a,0.45,lf))(R.randrange(360))) for _ in range(16)]
    return d,bg,wrap(parts)
def blossoms(p):
    n,bg,bg2,m,m2,ac,lf=p; d=''
    def bl(x,y,r,c,c2):
        pet=''.join(f'<ellipse cx="{x+math.cos(math.radians(t))*r*0.6:.0f}" cy="{y+math.sin(math.radians(t))*r*0.6:.0f}" rx="{r*0.5:.0f}" ry="{r*0.32:.0f}" transform="rotate({t} {x+math.cos(math.radians(t))*r*0.6:.0f} {y+math.sin(math.radians(t))*r*0.6:.0f})" fill="{c}"/>' for t in range(0,360,72))
        return pet+f'<circle cx="{x}" cy="{y}" r="{r*0.25:.0f}" fill="{c2}"/>'
    parts=[(R.randrange(T),R.randrange(T),(lambda r,c:lambda X,Y: bl(X,Y,r,c,ac))(R.randrange(30,70),R.choice([m,m2]))) for _ in range(34)]
    parts+=[(R.randrange(T),R.randrange(T),(lambda a:lambda X,Y: leaf(X,Y,a,0.4,lf))(R.randrange(360))) for _ in range(20)]
    return d,bg,wrap(parts)
def stripes(p):
    n,bg,bg2,m,m2,ac,lf=p; d=f'<linearGradient id="om" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{bg}"/><stop offset="0.5" stop-color="{m2}"/><stop offset="1" stop-color="{bg}"/></linearGradient>'
    s=''
    for i in range(0,T,125):
        s+=f'<rect x="{i}" y="0" width="70" height="{T}" fill="{m}" opacity="0.55"/><rect x="{i+78}" y="0" width="6" height="{T}" fill="{ac}"/><rect x="{i+92}" y="0" width="2" height="{T}" fill="{ac}"/>'
    s+=wrap([(R.randrange(T),R.randrange(T),(lambda a:lambda X,Y: leaf(X,Y,a,0.6,lf,0.85))(R.randrange(360))) for _ in range(10)])
    return d,bg,s
def tropical(p):
    n,bg,bg2,m,m2,ac,lf=p; d=''
    def mon(x,y,a,sc,c):
        leafp="M0 160 C-40 110,-170 60,-150 -50 C-135 -130,-40 -150,0 -90 C40 -150,135 -130,150 -50 C170 60,40 110,0 160Z"
        slits=''.join(f'<path d="M{sx} {sy} L{sx*1.9:.0f} {sy*1.6:.0f}" stroke="{bg}" stroke-width="12" stroke-linecap="round"/>' for sx,sy in [(-60,-20),(-70,40),(60,-20),(70,40),(-45,-75),(45,-75)])
        return f'<g transform="translate({x},{y}) rotate({a}) scale({sc})"><path d="M0 160 L0 230" stroke="{c}" stroke-width="10"/><path d="{leafp}" fill="{c}"/>{slits}<path d="M0 150 L0 -80" stroke="{bg}" stroke-width="6"/></g>'
    parts=[(R.randrange(T),R.randrange(T),(lambda a,sc,c:lambda X,Y: mon(X,Y,a,sc,c))(R.randrange(360),R.uniform(0.6,0.95),R.choice([lf,m,m2]))) for _ in range(8)]
    parts+=[(R.randrange(T),R.randrange(T),lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="14" fill="{ac}"/><circle cx="{X+22}" cy="{Y+10}" r="9" fill="{ac}"/>') for _ in range(7)]
    return d,bg,wrap(parts)
def lilies(p):
    n,bg,bg2,m,m2,ac,lf=p; d=grad('bg',bg,bg2,False)
    def lily(x,y,a):
        petals=''.join(f'<path transform="rotate({t})" d="M0 0 C30 -40,25 -110,0 -150 C-25 -110,-30 -40,0 0Z" fill="{m}" stroke="{m2}" stroke-width="4"/>' for t in range(0,360,60))
        stam=''.join(f'<line x1="0" y1="0" x2="{60*math.cos(math.radians(t)):.0f}" y2="{60*math.sin(math.radians(t)):.0f}" stroke="{ac}" stroke-width="4"/><circle cx="{60*math.cos(math.radians(t)):.0f}" cy="{60*math.sin(math.radians(t)):.0f}" r="7" fill="{ac}"/>' for t in range(15,360,60))
        stem=f'<path d="M0 0 C40 120,-20 220,30 330" fill="none" stroke="{lf}" stroke-width="10"/>'+leaf(10,150,60,0.9,lf)+leaf(5,230,120,0.9,lf)
        return f'<g transform="translate({x},{y}) rotate({a}) scale(0.8)">{stem}{petals}{stam}</g>'
    return d,bg,wrap([(250,200,lambda X,Y: lily(X,Y,-15)),(750,650,lambda X,Y: lily(X,Y,20)),(720,150,lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="12" fill="{ac}"/>'),(250,700,lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="12" fill="{ac}"/>')])
def mosaic(p):
    n,bg,bg2,m,m2,ac,lf=p; d=''
    def star8(x,y,r,c,o):
        pts=' '.join(f'{x+math.cos(i*math.pi/8)*(r if i%2==0 else r*0.62):.0f},{y+math.sin(i*math.pi/8)*(r if i%2==0 else r*0.62):.0f}' for i in range(16))
        return f'<polygon points="{pts}" fill="{c}" stroke="{o}" stroke-width="6"/>'
    s=''
    for gx in range(0,T,250):
        for gy in range(0,T,250):
            s+=star8(gx+125,gy+125,110,m,ac)+star8(gx+125,gy+125,55,m2,ac)+f'<circle cx="{gx+125}" cy="{gy+125}" r="14" fill="{ac}"/>'
            s+=f'<path d="M{gx} {gy+125} L{gx+30} {gy+95} L{gx+60} {gy+125} L{gx+30} {gy+155}Z" fill="{lf}"/>'
    return d,bg,s
def gems(p):
    n,bg,bg2,m,m2,ac,lf=p; d=grad('bg',bg,bg2,False)+f'<linearGradient id="gm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{m2}"/><stop offset="1" stop-color="{m}"/></linearGradient>'
    def gem(x,y,s,a):
        return f'<g transform="translate({x},{y}) rotate({a}) scale({s})"><path d="M-60 -20 L-30 -55 L30 -55 L60 -20 L0 60Z" fill="url(#gm)" stroke="{ac}" stroke-width="5"/><path d="M-60 -20 L60 -20 M-30 -55 L-12 -20 L0 60 L12 -20 L30 -55" fill="none" stroke="{ac}" stroke-width="3"/></g>'
    parts=[(R.randrange(T),R.randrange(T),(lambda s,a:lambda X,Y: gem(X,Y,s,a))(R.uniform(0.5,1.2),R.randrange(-30,30))) for _ in range(22)]
    parts+=[(R.randrange(T),R.randrange(T),lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="5" fill="{ac}"/>') for _ in range(40)]
    return d,bg,wrap(parts)
def brush(p):
    n,bg,bg2,m,m2,ac,lf=p; d=grad('bg',bg,bg2,False)
    def stroke(x,y,a,c,w):
        return f'<path transform="translate({x},{y}) rotate({a})" d="M-220 0 C-90 -{w},90 {w},220 0 C90 {w//2},-90 -{w//2},-220 0Z" fill="{c}" opacity="0.85"/>'
    parts=[(R.randrange(T),R.randrange(T),(lambda a,c,w:lambda X,Y: stroke(X,Y,a,c,w))(R.randrange(180),R.choice([m,m2,lf]),R.randrange(50,95))) for _ in range(22)]
    parts+=[(R.randrange(T),R.randrange(T),(lambda a:lambda X,Y: f'<path transform="translate({X},{Y}) rotate({a})" d="M-60 0 L60 0" stroke="{ac}" stroke-width="6" stroke-linecap="round"/>')(R.randrange(180))) for _ in range(14)]
    return d,bg,wrap(parts)
def baroque(p):
    n,bg,bg2,m,m2,ac,lf=p; d=''
    def scroll(x,y,sc,flip):
        c=f'<path d="M0 0 C40 -60,120 -60,130 0 C138 50,80 70,60 30 C45 0,80 -15,95 5" fill="none" stroke="{ac}" stroke-width="12" stroke-linecap="round"/><path d="M0 0 C-30 50,-100 60,-120 10" fill="none" stroke="{ac}" stroke-width="10" stroke-linecap="round"/>'
        c+=leaf(10,-10,-60,0.55,m)+leaf(-60,40,150,0.5,m2)+f'<circle cx="130" cy="0" r="10" fill="{m2}"/>'
        return f'<g transform="translate({x},{y}) scale({-sc if flip else sc},{sc})">{c}</g>'
    def medal(x,y):
        petals=''.join(f'<ellipse cx="{x+math.cos(math.radians(t))*46:.0f}" cy="{y+math.sin(math.radians(t))*46:.0f}" rx="30" ry="14" transform="rotate({t} {x+math.cos(math.radians(t))*46:.0f} {y+math.sin(math.radians(t))*46:.0f})" fill="{m}" stroke="{ac}" stroke-width="4"/>' for t in range(0,360,30))
        return petals+f'<circle cx="{x}" cy="{y}" r="26" fill="{ac}"/><circle cx="{x}" cy="{y}" r="12" fill="{m2}"/>'
    parts=[(250,250,lambda X,Y: medal(X,Y)),(750,750,lambda X,Y: medal(X,Y)),(750,250,lambda X,Y: f'<g transform="translate({X},{Y}) scale(0.6) translate({-X},{-Y})">'+medal(X,Y)+'</g>'),(250,750,lambda X,Y: f'<g transform="translate({X},{Y}) scale(0.6) translate({-X},{-Y})">'+medal(X,Y)+'</g>')]
    for cx,cy in [(250,250),(750,750)]:
        for a,fl in [(0,False),(180,True)]:
            parts.append((cx+(110 if not fl else -110),cy+40,(lambda fl:lambda X,Y: scroll(X,Y,1.0,fl))(fl)))
        parts.append((cx+250,cy-250,lambda X,Y: f'<circle cx="{X}" cy="{Y}" r="16" fill="{ac}"/>'))
    return d,bg,wrap(parts)
def lace(p):
    n,bg,bg2,m,m2,ac,lf=p; d=''
    lc=m2 if m2.lower() not in (bg.lower(),) else '#ffffff'
    s=''
    for gx in range(0,T,250):
        for gy in range(0,T,250):
            x,y=gx+125,gy+125
            s+=''.join(f'<circle cx="{x+math.cos(math.radians(t))*70:.0f}" cy="{y+math.sin(math.radians(t))*70:.0f}" r="26" fill="none" stroke="{lc}" stroke-width="5"/>' for t in range(0,360,45))
            s+=f'<circle cx="{x}" cy="{y}" r="40" fill="none" stroke="{lc}" stroke-width="7"/><circle cx="{x}" cy="{y}" r="12" fill="{ac}"/>'
            s+=''.join(f'<circle cx="{gx+i*25}" cy="{gy}" r="5" fill="{lc}"/>' for i in range(10))+''.join(f'<circle cx="{gx}" cy="{gy+i*25}" r="5" fill="{lc}"/>' for i in range(10))
    return d,bg,s
FAM=[('Peony Bloom',peony),('Damask',damask),('Paisley',paisley),('Blossom',blossoms),('Ombre Stripe',stripes),('Tropical Leaf',tropical),('Art Nouveau Lily',lilies),('Mosaic Star',mosaic),('Jewel Gems',gems),('Brushstroke',brush),('Baroque Scroll',baroque),('Lace Medallion',lace)]
def slug(s): return ''.join(c.lower() if c.isalnum() else '-' for c in s).strip('-').replace('--','-')
def make(i):
    fi,pi=i%len(FAM),(i//len(FAM))%len(PAL)
    fname,fn=FAM[fi]; p=PAL[pi]; R.seed(i*7919+3)
    defs,bgfill,body=fn(p)
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{T}" height="{T}" viewBox="0 0 {T} {T}"><defs>{defs}</defs><rect width="{T}" height="{T}" fill="{bgfill}"/>{body}</svg>'
    tile=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg.encode(),output_width=T,output_height=T))).convert('RGB')
    if False:
        t2=Image.new('RGB',(2*T,2*T)); t2.paste(tile,(0,0)); t2.paste(tile.transpose(Image.FLIP_LEFT_RIGHT),(T,0)); t2.paste(tile.transpose(Image.FLIP_TOP_BOTTOM),(0,T)); t2.paste(tile.transpose(Image.ROTATE_180),(T,T)); tile=t2
    return fname,p[0],tile
if __name__=='__main__':
    n=int(sys.argv[1]) if len(sys.argv)>1 else 20
    L=json.load(open('content/pod_aop.json')); have={d['s'] for d in L}
    made=0; i=0
    while made<n and i<len(FAM)*len(PAL):
        fname=FAM[i%len(FAM)][0]; pname=PAL[(i//len(FAM))%len(PAL)][0]
        s=slug(f'{fname} {pname}')
        if s not in have:
            fam,pal,tile=make(i); tw=tile.width
            im=Image.new('RGB',(SIZE,SIZE))
            for x in range(0,SIZE,tw):
                for y in range(0,SIZE,tw): im.paste(tile,(x,y))
            im.save(f'{OUT}/{s}.jpg',quality=80,optimize=True)
            tie=Image.new('RGB',(750,8250))
            small=tile.resize((tw*3//8,tw*3//8))
            for x in range(0,750,small.width):
                for y in range(0,8250,small.width): tie.paste(small,(x,y))
            tie.save(f'{OUT}/{s}-tie.jpg',quality=80,optimize=True)
            L.append({"s":s,"t":f"{fname} – {pname}","d":f"An original {fname.lower()} print in {pname.lower()} tones. Designed by Findly for evenings, weddings and special events.","tags":[fname.lower(),pname.lower(),"evening dress","event"],"k":"fashion"})
            made+=1
        i+=1
    json.dump(L,open('content/pod_aop.json','w'),ensure_ascii=False,indent=0)
    print('made',made)
