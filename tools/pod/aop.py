# Seamless fabric patterns for all-over-print fashion (dresses, skirts, kimono, scarves, ties)
import cairosvg, io, os, math
from PIL import Image
OUT='public/pod-aop'
T=750  # tile size px (at 6000px image = 8 repeats)
def svg(body,bg,w=T,h=T): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><rect width="{w}" height="{h}" fill="{bg}"/>{body}</svg>'
def wrap(fn):  # draw motif at all 9 offsets so it tiles seamlessly
    return ''.join(fn(dx,dy) for dx in (-T,0,T) for dy in (-T,0,T))
P={}
def pomegranate(x,y,c,g):
    return f'<g transform="translate({x},{y})"><circle r="70" fill="{c}"/><path d="M-22 -66 l10 -30 l12 18 l12 -18 l10 30z" fill="{c}"/><circle cx="-25" cy="10" r="7" fill="{g}"/><circle cx="20" cy="-5" r="7" fill="{g}"/><circle cx="0" cy="30" r="7" fill="{g}"/></g>'
def leaf(x,y,a,c,s=1):
    return f'<path transform="translate({x},{y}) rotate({a}) scale({s})" d="M0 0 C25 -30,60 -30,90 0 C60 30,25 30,0 0Z" fill="{c}"/>'
P['pomegranate-garden']=svg(wrap(lambda dx,dy: pomegranate(190+dx,190+dy,'#b3263a','#e7c46a')+pomegranate(565+dx,565+dy,'#b3263a','#e7c46a')+leaf(300+dx,250+dy,-30,'#4f7a3a')+leaf(80+dx,130+dy,200,'#4f7a3a')+leaf(670+dx,620+dy,-20,'#4f7a3a')+leaf(455+dx,505+dy,210,'#4f7a3a')+''.join(f'<circle cx="{x+dx}" cy="{y+dy}" r="9" fill="#e7c46a"/>' for x,y in [(375,375),(0,375),(375,0),(560,180),(190,560)])),'#f6efe2')
def arch(x,y,c):
    return f'<path transform="translate({x},{y})" d="M-110 150 V-20 A110 110 0 0 1 110 -20 V150" fill="none" stroke="{c}" stroke-width="18"/>'
P['jerusalem-arches']=svg(wrap(lambda dx,dy: arch(187+dx,200+dy,'#9c7b4f')+arch(562+dx,575+dy,'#9c7b4f')+f'<circle cx="{187+dx}" cy="{150+dy}" r="14" fill="#c9a227"/><circle cx="{562+dx}" cy="{525+dy}" r="14" fill="#c9a227"/>'),'#efe4d0')
def fan(x,y,c):
    return ''.join(f'<path transform="translate({x},{y})" d="M-{r} 0 A{r} {r} 0 0 1 {r} 0" fill="none" stroke="{c}" stroke-width="7"/>' for r in (40,75,110,145,180))
P['navy-deco-fans']=svg(wrap(lambda dx,dy: fan(187+dx,375+dy,'#d4af37')+fan(562+dx,375+dy,'#d4af37')+fan(0+dx,750+dy,'#d4af37')+fan(375+dx,750+dy,'#d4af37')+fan(0+dx,0+dy,'#d4af37')+fan(375+dx,0+dy,'#d4af37')),'#13233f')
def rose(x,y,c,d):
    return f'<g transform="translate({x},{y})"><circle r="85" fill="{c}"/>'+''.join(f'<path d="M0 0 m-{r} 0 a{r} {r} 0 1 1 {r*1.6:.0f} {r*0.5:.0f}" fill="none" stroke="{d}" stroke-width="8"/>' for r in (65,45,25))+'</g>'
P['blush-roses']=svg(wrap(lambda dx,dy: rose(190+dx,190+dy,'#f2b5c0','#d77a8f')+rose(565+dx,565+dy,'#f2b5c0','#d77a8f')+leaf(290+dx,260+dy,20,'#8fae8b')+leaf(95+dx,110+dy,210,'#8fae8b')+leaf(665+dx,640+dy,25,'#8fae8b')+leaf(470+dx,490+dy,215,'#8fae8b')),'#fdf6f3')
def diamond(x,y,c,s):
    return f'<path transform="translate({x},{y})" d="M0 -{s} L{s} 0 L0 {s} L-{s} 0Z" fill="none" stroke="{c}" stroke-width="10"/>'
P['emerald-lattice']=svg(wrap(lambda dx,dy: diamond(187+dx,187+dy,'#d4af37',150)+diamond(562+dx,562+dy,'#d4af37',150)+diamond(562+dx,187+dy,'#d4af37',150)+diamond(187+dx,562+dy,'#d4af37',150)+f'<circle cx="{187+dx}" cy="{187+dy}" r="22" fill="#d4af37"/><circle cx="{562+dx}" cy="{562+dy}" r="22" fill="#d4af37"/>'),'#0f5c4a')
def branch(x,y,a,c,o):
    s=f'<g transform="translate({x},{y}) rotate({a})"><path d="M0 0 L240 0" stroke="{c}" stroke-width="6"/>'
    for i in range(5): s+=leaf(30+i*45,0,-35,c,0.7)+leaf(30+i*45,0,35,c,0.7)
    return s+f'<ellipse cx="110" cy="28" rx="16" ry="22" fill="{o}"/><ellipse cx="200" cy="-26" rx="16" ry="22" fill="{o}"/></g>'
P['olive-branches']=svg(wrap(lambda dx,dy: branch(60+dx,200+dy,-20,'#6b7d3a','#3f4a22')+branch(430+dx,580+dy,-20,'#6b7d3a','#3f4a22')),'#f7f3e8')
import random
random.seed(7)
chips=[(random.randrange(T),random.randrange(T),random.randrange(10,34),random.choice(['#c9a227','#d77a8f','#2f5d9e','#4f7a3a','#9c7b4f']),random.randrange(180)) for _ in range(90)]
P['terrazzo']=svg(wrap(lambda dx,dy: ''.join(f'<path transform="translate({x+dx},{y+dy}) rotate({a})" d="M0 -{r} L{r} {r//2} L-{r//2} {r}Z" fill="{c}"/>' for x,y,r,c,a in chips)),'#f4f1ec')
def star(x,y,r,c):
    pts=' '.join(f'{x+math.cos(math.pi/2+i*math.pi/5)*(r if i%2==0 else r*0.45):.1f},{y-math.sin(math.pi/2+i*math.pi/5)*(r if i%2==0 else r*0.45):.1f}' for i in range(10))
    return f'<polygon points="{pts}" fill="{c}"/>'
random.seed(3)
st=[(random.randrange(T),random.randrange(T),random.choice([10,14,22,34])) for _ in range(40)]
P['midnight-stars']=svg(wrap(lambda dx,dy: ''.join(star(x+dx,y+dy,r,'#e9c46a') for x,y,r in st)),'#14193a')
def render(name,body,W,H):
    f=f'{OUT}/{name}.jpg'
    if os.path.exists(f): return
    tile=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=body.encode(),output_width=T,output_height=T))).convert('RGB')
    im=Image.new('RGB',(W,H))
    for x in range(0,W,T):
        for y in range(0,H,T): im.paste(tile,(x,y))
    im.save(f,quality=88)
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for k,v in P.items():
        render(k,v,6000,6000); render(k+'-tie',v.replace(f'width="{T}" height="{T}"',f'width="{T}" height="{T}"'),750,8250)
    print(len(P))
