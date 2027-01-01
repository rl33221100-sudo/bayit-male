import cairosvg, os, html
W,H=1500,1800
OUT='public/pod'
def rtl(s): return s[::-1]
def T(x,y,txt,size,font='Anton',fill='#1b1b1b',anchor='middle',weight='normal',ls=0,extra=''):
    return f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" letter-spacing="{ls}" {extra}>{html.escape(txt)}</text>'
def svg(body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{body}</svg>'
D={}
# icons
def candles(cx,cy,c):
    s=''
    for dx in (-90,90):
        x=cx+dx
        s+=f'<rect x="{x-28}" y="{cy}" width="56" height="300" rx="10" fill="{c}"/>'
        s+=f'<path d="M{x} {cy-110} C{x+45} {cy-50},{x+30} {cy-10},{x} {cy-10} C{x-30} {cy-10},{x-45} {cy-50},{x} {cy-110}Z" fill="#f6a623"/>'
        s+=f'<line x1="{x}" y1="{cy-10}" x2="{x}" y2="{cy}" stroke="{c}" stroke-width="8"/>'
    s+=f'<rect x="{cx-200}" y="{cy+300}" width="400" height="40" rx="20" fill="{c}"/>'
    return s
def toggle(cx,cy,on,c):
    return f'<rect x="{cx-170}" y="{cy-85}" width="340" height="170" rx="85" fill="{on}"/><circle cx="{cx+85}" cy="{cy}" r="68" fill="#fff"/>'
def mug(cx,cy,c):
    return f'<rect x="{cx-140}" y="{cy-150}" width="260" height="300" rx="40" fill="none" stroke="{c}" stroke-width="28"/><path d="M{cx+120} {cy-80} h40 a70 70 0 0 1 0 140 h-40" fill="none" stroke="{c}" stroke-width="28"/>'+''.join(f'<path d="M{cx-70+i*70} {cy-200} q30 -40 0 -80 q-30 -40 0 -80" fill="none" stroke="{c}" stroke-width="18" stroke-linecap="round"/>' for i in range(3))
def magnifier(cx,cy,c):
    return f'<circle cx="{cx}" cy="{cy}" r="150" fill="none" stroke="{c}" stroke-width="40"/><line x1="{cx+105}" y1="{cy+105}" x2="{cx+260}" y2="{cy+260}" stroke="{c}" stroke-width="56" stroke-linecap="round"/>'
def moon(cx,cy,c):
    return f'<path d="M{cx+60} {cy-180} a190 190 0 1 0 120 300 a150 150 0 1 1 -120 -300z" fill="{c}"/>'+''.join(f'<circle cx="{cx+x}" cy="{cy+y}" r="{r}" fill="{c}"/>' for x,y,r in [(230,-160,16),(280,-60,10),(170,-250,10)])
def heart(cx,cy,c,s=1):
    return f'<path transform="translate({cx},{cy}) scale({s})" d="M0 60 C-120 -40,-60 -140,0 -70 C60 -140,120 -40,0 60Z" fill="{c}"/>'
def sun(cx,cy,c):
    rays=''.join(f'<rect x="{cx-14}" y="{cy-300}" width="28" height="90" rx="14" fill="{c}" transform="rotate({a} {cx} {cy})"/>' for a in range(0,360,30))
    return rays+f'<circle cx="{cx}" cy="{cy}" r="170" fill="{c}"/>'
def waves(y,c):
    return ''.join(f'<path d="M300 {y+i*70} q75 -50 150 0 t150 0 t150 0 t150 0 t150 0 t150 0" fill="none" stroke="{c}" stroke-width="24" stroke-linecap="round"/>' for i in range(3))
def skyline(y,c):
    # original minimal old-city style silhouette: walls, dome, towers
    s=f'<rect x="250" y="{y}" width="1000" height="22" fill="{c}"/>'
    s+=f'<path d="M300 {y} v-160 h40 v-30 h30 v30 h40 v-30 h30 v30 h40 v160z" fill="{c}"/>'
    s+=f'<rect x="560" y="{y-230}" width="380" height="230" fill="{c}"/><path d="M590 {y-230} a160 160 0 0 1 320 0z" fill="{c}"/><rect x="745" y="{y-420}" width="10" height="40" fill="{c}"/>'
    s+=f'<rect x="1010" y="{y-330}" width="70" height="330" fill="{c}"/><path d="M1000 {y-330} l45 -80 l45 80z" fill="{c}"/>'
    s+=f'<path d="M1120 {y} v-140 h40 v-25 h30 v25 h40 v140z" fill="{c}"/>'
    s+=''.join(f'<rect x="{620+i*70}" y="{y-150}" width="30" height="80" rx="15" fill="#fff"/>' for i in range(4))
    return s
INK='#1b1b1b'
D['dad-mode-on']=svg(T(750,620,'DAD MODE',260)+toggle(750,860,'#2e9e5b',INK)+T(750,1180,'ON',230,fill='#2e9e5b')+T(750,1330,'NO SLEEP · ALL SNACKS',70,font='Montserrat',weight='bold',ls=6))
D['shabbat-mode']=svg(candles(750,560,INK)+T(750,1130,'SHABBAT',240)+T(750,1340,'MODE',180,fill='#c8811a')+T(750,1460,'PHONE OFF · FAMILY ON',62,font='Montserrat',weight='bold',ls=6))
D['will-trade-sleep']=svg(mug(750,620,INK)+T(750,980,'WILL TRADE',160)+T(750,1210,'SLEEP',220,fill='#8a4b2a')+T(750,1380,'FOR COFFEE',150))
D['new-dad-2026']=svg(T(750,560,'EST.',120,font='Archivo Black')+T(750,860,'2026',330,font='Archivo Black',fill='#2f5d9e')+'<rect x="330" y="905" width="840" height="14" fill="#1b1b1b"/>'+T(750,1130,'NEW DAD',190)+T(750,1240,'LEVEL UNLOCKED',80,font='Montserrat',weight='bold',ls=8))
D['born-to-nap']=svg(moon(750,600,'#6c63b5')+T(750,1060,'BORN',220)+T(750,1290,'TO NAP',220,fill='#6c63b5'))
D['mazel-tov-its-me']=svg(heart(750,560,'#e2574c',3)+T(750,980,'MAZEL TOV,',170)+T(750,1220,"IT'S ME!",220,fill='#e2574c'))
D['deal-hunter']=svg(magnifier(700,620,INK)+T(700,660,'%',170,font='Archivo Black',fill='#f68b1e')+T(750,1120,'DEAL',230)+T(750,1370,'HUNTER',230,fill='#f68b1e'))
D['compared-5-countries']=svg(T(750,500,'I COMPARED',140)+T(750,690,'PRICES IN',140)+T(750,960,'5',300,font='Archivo Black',fill='#2f5d9e')+T(750,1140,'COUNTRIES',160)+T(750,1300,'BEFORE BUYING THIS SHIRT',62,font='Montserrat',weight='bold',ls=4))
D['jerusalem-skyline']=svg(sun(750,620,'#e7a33e')+skyline(1000,INK)+T(750,1220,'JERUSALEM',200)+T(750,1340,'· CITY OF GOLD ·',70,font='Montserrat',weight='bold',ls=10,fill='#c8811a'))
D['abba-on-duty-he']=svg(T(750,700,rtl('אבא'),330,font='Open Sans',weight='bold')+T(750,1000,rtl('במשמרת'),250,font='Open Sans',weight='bold',fill='#2e9e5b')+T(750,1180,rtl('בלי הפסקות קפה'),80,font='Open Sans',weight='bold'))
D['mom-of-the-year']=svg(T(750,540,'MOM',280)+T(750,780,'OF THE YEAR',160,fill='#d1477a')+T(750,960,'(EVERY YEAR)',110,font='Montserrat',weight='bold')+heart(750,1200,'#d1477a',1.6))
D['plant-parent']=svg('<path d="M750 900 C600 820,560 620,640 520 C720 620,760 760,750 900Z" fill="#3f8f4f"/><path d="M750 900 C900 820,940 620,860 520 C780 620,740 760,750 900Z" fill="#5cae6b"/><path d="M600 900 h300 l-40 260 h-220z" fill="#b5643a"/>'+T(750,1330,'PLANT PARENT',170)+T(750,1450,'THEY ALL HAVE NAMES',64,font='Montserrat',weight='bold',ls=6,fill='#3f8f4f'))
D['out-of-office-beach']=svg(sun(750,560,'#f6a623')+waves(850,'#2b8fc7')+T(750,1200,'OUT OF OFFICE',170)+T(750,1360,'AT THE BEACH',120,fill='#2b8fc7'))
D['bagels-greater']=svg('<circle cx="750" cy="620" r="260" fill="#d99a4e"/><circle cx="750" cy="620" r="80" fill="#fff"/>'+''.join(f'<circle cx="{750+x}" cy="{620+y}" r="9" fill="#fff"/>' for x,y in [(-150,-120),(-60,-190),(60,-180),(160,-110),(-190,20),(190,40),(-120,150),(120,160)])+T(750,1100,'BAGELS',220)+T(750,1310,'> EVERYTHING',160,fill='#b5643a'))
D['team-no-sleep']=svg(T(750,560,'TEAM',240)+T(750,830,'NO SLEEP',220,fill='#6c63b5')+'<rect x="380" y="920" width="740" height="14" fill="#1b1b1b"/>'+T(750,1060,'EST. NEWBORN',110,font='Montserrat',weight='bold',ls=8)+moon(750,1420,'#6c63b5').replace('r="16"','r="12"'))
D['hummus-life']=svg('<ellipse cx="750" cy="640" rx="330" ry="140" fill="#e9cf9a"/><ellipse cx="750" cy="620" rx="210" ry="70" fill="#d9b56f"/><circle cx="700" cy="610" r="18" fill="#6f8f3a"/><circle cx="790" cy="625" r="15" fill="#6f8f3a"/><path d="M640 620 q110 -40 220 0" stroke="#c96b2b" stroke-width="14" fill="none"/>'+T(750,960,'LIFE IS',150)+T(750,1180,'BETTER',210,fill='#c96b2b')+T(750,1350,'WITH HUMMUS',140))
D['grandpa-original']=svg(T(750,580,'GRANDPA',240)+T(750,770,'THE ORIGINAL',140,fill='#2f5d9e')+T(750,1020,'LEGEND',240)+T(750,1160,'SINCE WAY BACK',70,font='Montserrat',weight='bold',ls=10))
D['big-sister-unlocked']=svg('<path d="M750 420 l60 120 l130 20 l-95 92 l22 130 l-117 -62 l-117 62 l22 -130 l-95 -92 l130 -20z" fill="#f6a623"/>'+T(750,1010,'BIG SISTER',190)+T(750,1210,'UNLOCKED',180,fill='#d1477a')+T(750,1340,'NEW LEVEL · NEW BOSS',64,font='Montserrat',weight='bold',ls=6))
D['big-brother-unlocked']=D['big-sister-unlocked'].replace('BIG SISTER','BIG BROTHER').replace('#d1477a','#2f5d9e')
D['savta-best-he']=svg(heart(750,520,'#d1477a',2.2)+T(750,950,rtl('סבתא'),300,font='Open Sans',weight='bold')+T(750,1180,rtl('הכי טובה בעולם'),130,font='Open Sans',weight='bold',fill='#d1477a'))

# ---- weddings & events ----
def rings(cx,cy,c,acc):
    return f'<circle cx="{cx-70}" cy="{cy}" r="130" fill="none" stroke="{c}" stroke-width="30"/><circle cx="{cx+70}" cy="{cy}" r="130" fill="none" stroke="{acc}" stroke-width="30"/><path d="M{cx+70} {cy-175} l30 -40 l-30 -30 l-30 30z" fill="{acc}"/>'
def veil(cx,cy,c):
    return f'<path d="M{cx} {cy-200} C{cx-260} {cy-120},{cx-260} {cy+160},{cx-200} {cy+230} L{cx+200} {cy+230} C{cx+260} {cy+160},{cx+260} {cy-120},{cx} {cy-200}Z" fill="none" stroke="{c}" stroke-width="22"/><circle cx="{cx}" cy="{cy-200}" r="30" fill="{c}"/>'
def chuppah(cx,cy,c,acc):
    s=f'<rect x="{cx-260}" y="{cy-140}" width="24" height="380" fill="{c}"/><rect x="{cx+236}" y="{cy-140}" width="24" height="380" fill="{c}"/>'
    s+=f'<path d="M{cx-300} {cy-140} Q{cx} {cy-320} {cx+300} {cy-140} Z" fill="{acc}"/>'
    s+=''.join(f'<circle cx="{cx-240+i*60}" cy="{cy-150}" r="16" fill="#fff"/>' for i in range(9))
    return s
def glasses(cx,cy,c,acc):
    g=lambda x,a:f'<g transform="rotate({a} {x} {cy})"><path d="M{x-60} {cy-160} h120 l-20 170 h-80z" fill="{acc}" stroke="{c}" stroke-width="16"/><rect x="{x-8}" y="{cy+10}" width="16" height="150" fill="{c}"/><rect x="{x-60}" y="{cy+150}" width="120" height="18" rx="9" fill="{c}"/></g>'
    return g(cx-80,-12)+g(cx+80,12)+''.join(f'<circle cx="{cx+x}" cy="{cy-220+y}" r="12" fill="{acc}"/>' for x,y in [(-20,0),(30,-40),(0,-80)])
def tallit_stripes(cy,c):
    return ''.join(f'<rect x="300" y="{cy+i*46}" width="900" height="20" fill="{c}"/>' for i in range(3))
EV='#c9a227'
D['bride-mode-on']=svg(T(750,600,'BRIDE MODE',230)+toggle(750,840,EV,INK)+T(750,1160,'ON',230,fill=EV)+T(750,1310,'SAY YES · THEN DANCE',66,font='Montserrat',weight='bold',ls=6))
D['groom-mode-on']=svg(T(750,600,'GROOM MODE',220)+toggle(750,840,'#2f5d9e',INK)+T(750,1160,'ON',230,fill='#2f5d9e')+T(750,1310,'SUIT UP · SHOW UP',66,font='Montserrat',weight='bold',ls=6))
D['kallah-he']=svg(veil(750,640,EV)+T(750,1180,rtl('כלה'),330,font='Open Sans',weight='bold')+T(750,1360,rtl('הכי מאושרת שיש'),110,font='Open Sans',weight='bold',fill=EV))
D['chatan-he']=svg(rings(750,600,INK,'#2f5d9e')+T(750,1120,rtl('חתן'),330,font='Open Sans',weight='bold')+T(750,1300,rtl('מוכן לחופה'),120,font='Open Sans',weight='bold',fill='#2f5d9e'))
D['under-the-chuppah']=svg(chuppah(750,700,INK,EV)+T(750,1180,'UNDER THE',150)+T(750,1390,'CHUPPAH',230,fill=EV)+T(750,1520,'EST. 2026',80,font='Montserrat',weight='bold',ls=10))
D['mother-of-the-bride']=svg(heart(750,520,'#d1477a',2.4)+T(750,950,'MOTHER',230)+T(750,1130,'OF THE BRIDE',150,fill='#d1477a')+T(750,1280,'PROUD · EMOTIONAL · READY',60,font='Montserrat',weight='bold',ls=6))
D['father-of-the-bride']=svg(rings(750,560,INK,EV)+T(750,970,'FATHER',230)+T(750,1150,'OF THE BRIDE',150,fill=EV)+T(750,1300,'I WILL PROBABLY CRY',64,font='Montserrat',weight='bold',ls=6))
D['just-engaged']=svg(rings(750,560,INK,EV)+T(750,980,'JUST',220)+T(750,1220,'ENGAGED',230,fill=EV)+T(750,1360,'SHE SAID YES',72,font='Montserrat',weight='bold',ls=10))
D['sheva-brachot-crew']=svg(glasses(750,620,INK,EV)+T(750,1100,'SHEVA BRACHOT',170)+T(750,1300,'CREW',230,fill=EV)+T(750,1430,'SEVEN NIGHTS · ONE PARTY',62,font='Montserrat',weight='bold',ls=6))
D['bar-mitzvah-boy']=svg(tallit_stripes(480,'#2f5d9e')+T(750,900,'BAR MITZVAH',190)+T(750,1130,'BOY',260,fill='#2f5d9e')+T(750,1270,'TODAY I AM 13',80,font='Montserrat',weight='bold',ls=10))
D['bat-mitzvah-girl']=svg(heart(750,560,'#d1477a',2.2)+T(750,960,'BAT MITZVAH',190)+T(750,1180,'GIRL',250,fill='#d1477a')+T(750,1320,'TWELVE AND FABULOUS',70,font='Montserrat',weight='bold',ls=8))
D['mazel-tov-newlyweds']=svg(glasses(750,620,INK,EV)+T(750,1090,'MAZEL TOV',210)+T(750,1300,'NEWLYWEDS',190,fill=EV))

# ---- 2026-12-23 ----
def grad_cap(cx,cy,c,acc):
    return f'<path d="M{cx} {cy-150} L{cx+300} {cy-40} L{cx} {cy+70} L{cx-300} {cy-40}Z" fill="{c}"/><path d="M{cx-170} {cy+10} v110 q170 80 340 0 v-110 l-170 60z" fill="{c}"/><path d="M{cx} {cy-40} L{cx+230} {cy+10} v150" fill="none" stroke="{acc}" stroke-width="14"/><rect x="{cx+212}" y="{cy+150}" width="36" height="80" rx="10" fill="{acc}"/>'
def tree(cx,cy,c,acc):
    s=f'<rect x="{cx-30}" y="{cy}" width="60" height="230" rx="12" fill="{c}"/>'
    s+=''.join(f'<circle cx="{cx+x}" cy="{cy+y}" r="{r}" fill="{acc}"/>' for x,y,r in [(0,-130,150),(-140,-30,110),(140,-30,110),(-90,-230,100),(90,-230,100)])
    s+=''.join(f'<circle cx="{cx+x}" cy="{cy+y}" r="22" fill="#d1477a"/>' for x,y in [(-60,-120),(70,-60),(20,-250),(-150,-10),(160,-170)])
    return s
STAR='<path d="M750 420 l60 120 l130 20 l-95 92 l22 130 l-117 -62 l-117 62 l22 -130 l-95 -92 l130 -20z" fill="#5aa9e6"/>'
D['best-man-on-duty']=svg(rings(750,560,INK,EV)+T(750,980,'BEST MAN',230)+T(750,1200,'ON DUTY',200,fill=EV)+T(750,1340,'RINGS · SPEECH · DANCE FLOOR',58,font='Montserrat',weight='bold',ls=5))
D['brit-guest-of-honor']=svg(STAR+T(750,1000,'GUEST',230)+T(750,1200,'OF HONOR',170,fill='#5aa9e6')+T(750,1340,'MY VERY FIRST PARTY',66,font='Montserrat',weight='bold',ls=8))
D['still-dancing-anniversary']=svg(heart(670,560,'#d1477a',1.8)+heart(840,600,EV,1.8)+T(750,1000,'STILL',230)+T(750,1220,'DANCING',220,fill='#d1477a')+T(750,1360,'TOGETHER SINCE THE CHUPPAH',56,font='Montserrat',weight='bold',ls=5))
D['graduate-class-2027']=svg(grad_cap(750,600,INK,EV)+T(750,1060,'GRADUATE',220)+T(750,1270,'CLASS OF 2027',150,fill=EV)+T(750,1400,'NEXT STOP · EVERYWHERE',62,font='Montserrat',weight='bold',ls=8))
D['tu-bishvat-he']=svg(tree(750,560,INK,'#3f8f4e')+T(750,1150,rtl('ט"ו בשבט'),250,font='Open Sans',weight='bold')+T(750,1360,rtl('שמח ופורח'),140,font='Open Sans',weight='bold',fill='#3f8f4e'))

# ---- 2026-12-24 ----
def cake(cx,cy,c,acc):
    s=f'<rect x="{cx-260}" y="{cy}" width="520" height="200" rx="24" fill="{c}"/><rect x="{cx-200}" y="{cy-150}" width="400" height="150" rx="20" fill="{acc}"/>'
    s+=f'<path d="M{cx-260} {cy+40} q65 50 130 0 t130 0 t130 0 t130 0" fill="none" stroke="#fff" stroke-width="18"/>'
    for dx in (-110,0,110):
        x=cx+dx
        s+=f'<rect x="{x-14}" y="{cy-260}" width="28" height="110" rx="8" fill="{c}"/><path d="M{x} {cy-340} C{x+30} {cy-300},{x+20} {cy-270},{x} {cy-270} C{x-20} {cy-270},{x-30} {cy-300},{x} {cy-340}Z" fill="#f6a623"/>'
    return s
def mask(cx,cy,c,acc):
    s=f'<path d="M{cx-300} {cy-80} Q{cx} {cy-150} {cx+300} {cy-80} Q{cx+300} {cy+140} {cx+80} {cy+120} Q{cx} {cy+40} {cx-80} {cy+120} Q{cx-300} {cy+140} {cx-300} {cy-80}Z" fill="{acc}"/>'
    s+=f'<ellipse cx="{cx-140}" cy="{cy+10}" rx="80" ry="48" fill="#fff"/><ellipse cx="{cx+140}" cy="{cy+10}" rx="80" ry="48" fill="#fff"/>'
    s+=f'<path d="M{cx+300} {cy-80} q80 -120 30 -240" fill="none" stroke="{c}" stroke-width="18" stroke-linecap="round"/>'
    s+=''.join(f'<circle cx="{cx+x}" cy="{cy+y}" r="16" fill="{c}"/>' for x,y in [(-220,-110),(0,-125),(220,-110)])
    return s
D['sister-of-the-bride']=svg(heart(750,520,'#8e5bb5',2.4)+T(750,950,'SISTER',230)+T(750,1130,'OF THE BRIDE',150,fill='#8e5bb5')+T(750,1280,'FIRST TO KNOW · LAST TO LEAVE',56,font='Montserrat',weight='bold',ls=5))
D['birthday-crew']=svg(cake(750,640,INK,'#e2574c')+T(750,1130,'BIRTHDAY',220)+T(750,1340,'CREW',220,fill='#e2574c')+T(750,1470,'HERE FOR THE CAKE',70,font='Montserrat',weight='bold',ls=8))
D['mazal-tov-chatan-kallah-he']=svg(glasses(750,620,INK,EV)+T(750,1110,rtl('מזל טוב'),270,font='Open Sans',weight='bold')+T(750,1330,rtl('לחתן ולכלה'),150,font='Open Sans',weight='bold',fill=EV))
D['purim-costume-loading']=svg(mask(750,660,INK,'#8e5bb5')+T(750,1080,'COSTUME',230)+T(750,1290,'LOADING...',200,fill='#8e5bb5')+'<rect x="420" y="1360" width="660" height="60" rx="30" fill="none" stroke="#1b1b1b" stroke-width="14"/><rect x="438" y="1378" width="440" height="24" rx="12" fill="#8e5bb5"/>')
D['certified-cuddle-expert']=svg(heart(750,560,'#e98aa8',2.6)+T(750,980,'CERTIFIED',200)+T(750,1200,'CUDDLE',220,fill='#e98aa8')+T(750,1380,'EXPERT',180))

# ---- 2026-12-25 ----
def bouquet(cx,cy,c,acc):
    s=f'<path d="M{cx-170} {cy+20} L{cx} {cy+330} L{cx+170} {cy+20}Z" fill="{c}"/>'
    s+=''.join(f'<circle cx="{cx+x}" cy="{cy+y}" r="78" fill="{acc}"/><circle cx="{cx+x}" cy="{cy+y}" r="26" fill="#fff"/>' for x,y in [(-150,-10),(150,-10),(-75,-130),(75,-130),(0,-20)])
    s+=f'<path d="M{cx-60} {cy+190} q60 -40 120 0 M{cx} {cy+175} l-50 110 M{cx} {cy+175} l50 110" fill="none" stroke="{acc}" stroke-width="20" stroke-linecap="round"/>'
    return s
D['maid-of-honor-ready']=svg(bouquet(750,520,INK,'#d1477a')+T(750,1040,'MAID OF HONOR',180)+T(750,1250,'READY',220,fill='#d1477a')+T(750,1380,'TISSUES · LIPSTICK · SPEECH',58,font='Montserrat',weight='bold',ls=5))
D['mother-of-the-groom']=svg(rings(750,560,INK,'#2f5d9e')+T(750,970,'MOTHER',230)+T(750,1150,'OF THE GROOM',150,fill='#2f5d9e')+T(750,1300,'I RAISED THIS ONE',66,font='Montserrat',weight='bold',ls=6))
D['engaged-he']=svg(rings(750,580,INK,EV)+T(750,1120,rtl('מאורסים'),260,font='Open Sans',weight='bold')+T(750,1320,rtl('ומחכים לחופה'),130,font='Open Sans',weight='bold',fill=EV))
D['cozy-season']=svg(mug(750,660,INK)+heart(735,670,'#c96b2b',1.1)+T(750,1110,'COZY',240)+T(750,1330,'SEASON',220,fill='#c96b2b')+T(750,1460,'BLANKET · TEA · REPEAT',64,font='Montserrat',weight='bold',ls=6))
D['saba-best-he']=svg(heart(750,520,'#2f5d9e',2.2)+T(750,950,rtl('סבא'),300,font='Open Sans',weight='bold')+T(750,1180,rtl('הכי אהוב בעולם'),130,font='Open Sans',weight='bold',fill='#2f5d9e'))

# ---- 2026-12-27 ----
def sparkle(cx,cy,r,c):
    return f'<path d="M{cx} {cy-r} Q{cx+r*0.18} {cy-r*0.18} {cx+r} {cy} Q{cx+r*0.18} {cy+r*0.18} {cx} {cy+r} Q{cx-r*0.18} {cy+r*0.18} {cx-r} {cy} Q{cx-r*0.18} {cy-r*0.18} {cx} {cy-r}Z" fill="{c}"/>'
D['father-of-the-groom']=svg(rings(750,560,INK,EV)+T(750,970,'FATHER',230)+T(750,1150,'OF THE GROOM',150,fill=EV)+T(750,1300,'PROUD SINCE DAY ONE',66,font='Montserrat',weight='bold',ls=6))
D['bar-mitzvah-chatan-he']=svg(tallit_stripes(480,'#2f5d9e')+T(750,900,rtl('חתן'),300,font='Open Sans',weight='bold')+T(750,1160,rtl('בר מצווה'),220,font='Open Sans',weight='bold',fill='#2f5d9e')+T(750,1330,rtl('גדל לנו בחור'),110,font='Open Sans',weight='bold'))
D['still-choosing-you']=svg(heart(670,560,'#d1477a',1.8)+heart(840,600,INK,1.5)+T(750,1000,'ANNIVERSARY',190)+T(750,1210,'STILL CHOOSING YOU',120,fill='#d1477a')+T(750,1350,'EVERY SINGLE YEAR',66,font='Montserrat',weight='bold',ls=8))
D['hello-2027']=svg(sparkle(750,560,190,'#c9a227')+sparkle(520,460,70,INK)+sparkle(990,660,80,INK)+T(750,1040,'HELLO',230)+T(750,1310,'2027',300,font='Archivo Black',fill='#c9a227')+T(750,1440,'NEW YEAR · NEW PLANS',66,font='Montserrat',weight='bold',ls=8))
D['snack-inspector']=svg(magnifier(700,620,INK)+'<circle cx="700" cy="620" r="70" fill="#f68b1e"/><circle cx="680" cy="600" r="12" fill="#fff"/><circle cx="725" cy="640" r="10" fill="#fff"/>'+T(750,1120,'SNACK',240)+T(750,1350,'INSPECTOR',200,fill='#f68b1e')+T(750,1470,'TASTES EVERYTHING FIRST',62,font='Montserrat',weight='bold',ls=6))

# ---- 2026-12-28 ----
def bowtie(cx,cy,c,acc):
    return f'<path d="M{cx-40} {cy} L{cx-230} {cy-120} Q{cx-260} {cy} {cx-230} {cy+120}Z" fill="{c}"/><path d="M{cx+40} {cy} L{cx+230} {cy-120} Q{cx+260} {cy} {cx+230} {cy+120}Z" fill="{c}"/><rect x="{cx-50}" y="{cy-60}" width="100" height="120" rx="24" fill="{acc}"/>'
def challah(cx,cy,c,acc):
    s=''.join(f'<ellipse cx="{cx+x}" cy="{cy+y}" rx="95" ry="70" fill="{acc}" stroke="{c}" stroke-width="14" transform="rotate({r} {cx+x} {cy+y})"/>' for x,y,r in [(-240,20,-20),(-120,-20,20),(0,20,-20),(120,-20,20),(240,20,-20)])
    s+=''.join(f'<ellipse cx="{cx+x}" cy="{cy+y}" rx="10" ry="5" fill="{c}"/>' for x,y in [(-250,0),(-130,-40),(-10,0),(110,-40),(230,0),(-60,-60),(60,10)])
    return s
def star6(cx,cy,r,c,w=26):
    import math
    a=[(cx+r*math.sin(math.radians(i)),cy-r*math.cos(math.radians(i))) for i in range(0,360,60)]
    t1=' '.join(f'{a[i][0]:.0f},{a[i][1]:.0f}' for i in (0,2,4));t2=' '.join(f'{a[i][0]:.0f},{a[i][1]:.0f}' for i in (1,3,5))
    return f'<polygon points="{t1}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round"/><polygon points="{t2}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round"/>'
D['brother-of-the-bride']=svg(bowtie(750,580,INK,EV)+T(750,970,'BROTHER',230)+T(750,1150,'OF THE BRIDE',150,fill=EV)+T(750,1300,'HERE FOR THE DANCE FLOOR',62,font='Montserrat',weight='bold',ls=5))
D['bat-mitzvah-he']=svg(sparkle(750,520,170,'#d1477a')+sparkle(540,440,60,INK)+sparkle(960,610,70,INK)+T(750,980,rtl('בת מצווה'),250,font='Open Sans',weight='bold')+T(750,1200,rtl('גדלה לנו נסיכה'),140,font='Open Sans',weight='bold',fill='#d1477a'))
D['brit-welcome-he']=svg(star6(750,560,230,'#2f5d9e')+heart(750,575,'#2f5d9e',0.9)+T(750,1060,rtl('ברוך הבא'),260,font='Open Sans',weight='bold')+T(750,1270,rtl('מזל טוב לברית'),140,font='Open Sans',weight='bold',fill='#2f5d9e'))
D['challah-baker']=svg(challah(750,640,INK,'#d99a4e')+T(750,1000,'CHALLAH',240)+T(750,1220,'BAKER',220,fill='#c96b2b')+T(750,1360,'FRIDAY IS MY FAVORITE DAY',60,font='Montserrat',weight='bold',ls=5))
D['little-mensch']=svg(heart(750,560,'#3f8f4f',2.4)+T(750,980,'LITTLE',220)+T(750,1210,'MENSCH',240,fill='#3f8f4f')+T(750,1350,'BIG HEART · SMALL SHOES',62,font='Montserrat',weight='bold',ls=6))

D['groomsman-suit-up']=svg(bowtie(750,580,INK,'#2f5d9e')+T(750,970,'GROOMSMAN',220)+T(750,1160,'SUIT UP · SHOW UP',130,fill='#2f5d9e')+T(750,1300,'RINGS · TOASTS · DANCE MOVES',58,font='Montserrat',weight='bold',ls=5))
D['grandma-of-the-bride']=svg(bouquet(750,470,INK,'#d1477a')+T(750,1100,'GRANDMA',240)+T(750,1290,'OF THE BRIDE',150,fill='#d1477a')+T(750,1430,'FRONT ROW · TISSUES READY',62,font='Montserrat',weight='bold',ls=5))
D['one-year-down']=svg(rings(750,580,INK,EV)+T(750,1000,'ONE YEAR',230)+T(750,1210,'DOWN',200,fill=EV)+T(750,1350,'FOREVER TO GO',74,font='Montserrat',weight='bold',ls=10))
D['tel-aviv-sun-sea']=svg(sun(750,460,'#f6a623')+waves(820,'#2b8fc7')+T(750,1280,'TEL AVIV',230)+T(750,1420,'SUN · SEA · CITY',74,font='Montserrat',weight='bold',ls=10,fill='#2b8fc7'))
D['tiny-miracle']=svg(heart(750,580,'#e48aa8',2.6)+sparkle(530,430,60,INK)+sparkle(980,470,70,INK)+T(750,1020,'TINY',240)+T(750,1250,'MIRACLE',230,fill='#e48aa8')+T(750,1390,'BRAND NEW · MUCH LOVED',62,font='Montserrat',weight='bold',ls=6))

# ---- 2026-12-30 ----
def snowflake(cx,cy,r,c):
    import math
    s=''
    for a in range(0,180,60):
        s+=f'<g transform="rotate({a} {cx} {cy})"><rect x="{cx-12}" y="{cy-r}" width="24" height="{2*r}" rx="12" fill="{c}"/>'
        for d in (-1,1):
            y=cy+d*r*0.55
            s+=f'<path d="M{cx-70} {y-d*60} L{cx} {y} L{cx+70} {y-d*60}" fill="none" stroke="{c}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>'
        s+='</g>'
    return s
D['aunt-of-the-bride']=svg(bouquet(750,470,INK,'#8a5cc2')+T(750,1100,'AUNT',250)+T(750,1290,'OF THE BRIDE',150,fill='#8a5cc2')+T(750,1430,'FIRST ONE ON THE DANCE FLOOR',56,font='Montserrat',weight='bold',ls=4))
D['sheva-brachot-he']=svg(glasses(750,620,INK,EV)+T(750,1100,rtl('שבע ברכות'),230,font='Open Sans',weight='bold')+T(750,1300,rtl('שמחה כל השבוע'),130,font='Open Sans',weight='bold',fill=EV))
D['proud-mom-graduate']=svg(grad_cap(750,560,INK,'#2f9e8f')+T(750,1000,'PROUD MOM',220)+T(750,1190,'OF THE GRADUATE',130,fill='#2f9e8f')+T(750,1330,'CHEERING THE LOUDEST',62,font='Montserrat',weight='bold',ls=5))
D['winter-baby']=svg(snowflake(750,560,230,'#5aa9e6')+T(750,1020,'WINTER',230)+T(750,1240,'BABY',240,fill='#5aa9e6')+T(750,1380,'BORN IN THE COZY SEASON',62,font='Montserrat',weight='bold',ls=6))
D['shabbat-shalom-he']=svg(candles(750,440,INK)+T(750,1100,rtl('שבת שלום'),250,font='Open Sans',weight='bold')+T(750,1300,rtl('נרות חלה ומשפחה'),120,font='Open Sans',weight='bold',fill='#c96b2b'))

# ---- 2026-12-31 ----
D['flower-girl-petals']=svg(bouquet(750,480,INK,'#e48aa8')+T(750,1100,'FLOWER GIRL',210)+T(750,1300,'PETAL PATROL',150,fill='#e48aa8')+T(750,1440,'SMALL STEPS · BIG ENTRANCE',60,font='Montserrat',weight='bold',ls=5))
D['happy-birthday-he']=svg(cake(750,640,INK,'#8a5cc2')+T(750,1150,rtl('יום הולדת'),250,font='Open Sans',weight='bold')+T(750,1360,rtl('שמח וחגיגי'),150,font='Open Sans',weight='bold',fill='#8a5cc2'))
D['ten-years-together']=svg(rings(750,580,INK,EV)+T(750,1000,'TEN YEARS',230)+T(750,1210,'TOGETHER',200,fill=EV)+T(750,1350,'A DECADE OF US',74,font='Montserrat',weight='bold',ls=10))
D['grandpas-little-buddy']=svg(star6(750,560,220,'#2b8fc7')+heart(750,575,'#2b8fc7',0.8)+T(750,1040,"GRANDPA'S",220)+T(750,1260,'LITTLE BUDDY',170,fill='#2b8fc7')+T(750,1400,'NAP TIME PARTNER',66,font='Montserrat',weight='bold',ls=8))
D['tree-birthday-crew']=svg(tree(750,560,INK,'#3f8f4e')+T(750,1130,'TREE BIRTHDAY',190)+T(750,1330,'CREW',220,fill='#3f8f4e')+T(750,1460,'FIGS · DATES · ALMONDS',62,font='Montserrat',weight='bold',ls=6))

# ---- 2027-01-01 ----
D['uncle-of-the-groom']=svg(bowtie(750,580,INK,'#2f9e8f')+T(750,970,'UNCLE',250)+T(750,1150,'OF THE GROOM',150,fill='#2f9e8f')+T(750,1300,'SMILES · TOASTS · DANCE MOVES',58,font='Montserrat',weight='bold',ls=5))
D['wedding-dance-crew']=svg(sparkle(750,540,180,'#d1477a')+sparkle(520,430,70,INK)+sparkle(980,640,80,INK)+T(750,1020,'WEDDING',240)+T(750,1240,'DANCE CREW',180,fill='#d1477a')+T(750,1380,'FIRST ON · LAST OFF',70,font='Montserrat',weight='bold',ls=8))
D['bride-family-he']=svg(bouquet(750,480,INK,EV)+T(750,1110,rtl('משפחת הכלה'),210,font='Open Sans',weight='bold')+T(750,1320,rtl('שמחים ומתרגשים'),140,font='Open Sans',weight='bold',fill=EV))
D['brand-new-human']=svg(heart(750,560,'#5aa9e6',2.4)+T(750,980,'BRAND NEW',210)+T(750,1210,'HUMAN',240,fill='#5aa9e6')+T(750,1350,'HANDLE WITH LOVE',70,font='Montserrat',weight='bold',ls=8))
D['ima-boss-he']=svg(heart(750,520,'#e2574c',2.2)+T(750,960,rtl('אמא'),320,font='Open Sans',weight='bold')+T(750,1190,rtl('המנהלת של הבית'),130,font='Open Sans',weight='bold',fill='#e2574c'))

for k,v in D.items():
    if os.path.exists(f'{OUT}/{k}.png'): continue
    cairosvg.svg2png(bytestring=v.encode(),write_to=f'{OUT}/{k}.png',output_width=4500,output_height=5400)
print(len(D))
# --- crop transparent margins + record size in content/pod.json ---
from PIL import Image
import json
P=json.load(open('content/pod.json'))
for d in P:
    f=f"public/pod/{d['s']}.png"
    if not os.path.exists(f): continue
    im=Image.open(f);bb=im.getchannel('A').getbbox()
    if bb and (bb[0]>20 or bb[1]>20):
        w,h=bb[2]-bb[0],bb[3]-bb[1];pad=int(max(w,h)*0.03)
        im=im.crop((max(0,bb[0]-pad),max(0,bb[1]-pad),min(im.width,bb[2]+pad),min(im.height,bb[3]+pad)));im.save(f)
    d['w'],d['h']=im.size
json.dump(P,open('content/pod.json','w'),ensure_ascii=False,indent=0)
