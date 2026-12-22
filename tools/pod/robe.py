# Elegant script text for satin bridal robes (DTF, back + left chest)
import cairosvg, os, html
OUT='public/pod-aop'
R={'robe-bride':('Bride',None),'robe-bridesmaid':('Bridesmaid',None),'robe-maid-of-honor':('Maid of Honor',None),'robe-mother-of-the-bride':('Mother','of the Bride'),'robe-mrs':('Mrs.',None),'robe-kallah-he':('הלכ',None)}
GOLD='#c9a227'
for k,(a,b) in R.items():
    f=f'{OUT}/{k}.png'
    if os.path.exists(f): continue
    font="TeX Gyre Chorus" if not k.endswith('-he') else "Open Sans"
    size=520 if len(a)<8 else 380
    body=f'<text x="1800" y="{1250 if b else 1450}" font-family="{font}" font-size="{size}" fill="{GOLD}" text-anchor="middle" font-weight="{ "bold" if k.endswith("-he") else "normal"}">{html.escape(a)}</text>'
    if b: body+=f'<text x="1800" y="1800" font-family="TeX Gyre Chorus" font-size="300" fill="{GOLD}" text-anchor="middle">{html.escape(b)}</text>'
    cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" width="3600" height="2400">{body}</svg>'.encode(),write_to=f)
print('ok')
