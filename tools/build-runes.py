# Draws the runes of the Sealed Folios and saves them as a font: python3 tools/build-runes.py
# It needs fonttools, shapely and brotli. ORDER must stay the same as in js/core/runes.js.
import math
from pathlib import Path
from shapely.geometry import LineString,Point,Polygon
from shapely.ops import unary_union
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
def arc(cx,cy,r,a,b,n=20): return [(cx+r*math.cos(math.radians(a+(b-a)*i/n)),cy+r*math.sin(math.radians(a+(b-a)*i/n))) for i in range(n+1)]
S=[(2,0),(2,6)]
G={
'a':[S,[(2,6),(4,4)],[(2,4),(4,2)]], 'b':[[(1,0),(1,6)],[(1,6),(3,4.5),(1,3),(3.4,1.5),(1,0)]],
'c':[arc(2.4,3,2,70,290),('.',2.4,3)], 'd':[[(1,0),(1,6),(4,0),(4,6)]],
'e':[S,[(0,5),(2,3),(4,5)],('.',2,-.0)], 'f':[S,arc(2,4.4,1.5,-90,90)],
'g':[[(0,0),(4,6)],[(0,6),(4,0)],('.',2,5.4)], 'h':[[(1,0),(1,6)],[(3.6,0),(3.6,6)],[(1,4),(3.6,2)]],
'i':[S,('.',3.6,3)], 'j':[S,arc(2,1.6,1.5,90,270)],
'k':[[(1,0),(1,6)],[(3.8,6),(1,3),(3.8,0)]], 'l':[S,[(2,6),(0,4)]],
'm':[[(.5,0),(.5,6),(2.2,3.6),(3.9,6),(3.9,0)]], 'n':[S,[(.4,4),(3.6,2)]],
'o':[[(2,6),(3.8,3.8),(2,1.7),(.2,3.8),(2,6)],[(2,1.7),(.4,0)],[(2,1.7),(3.6,0)]], 'p':[S,[(2,0),(4,2)],[(2,0),(0,2)],('.',2,6)],
'q':[arc(2,3.6,1.8,0,360,32),[(2,1.8),(2,0)],('.',2,3.6)], 'r':[[(1,0),(1,6),(3.6,4.4),(1,3),(3.6,0)]],
's':[[(3.4,6),(.8,4),(3.4,2.2),(.8,0)]], 't':[S,[(0,4),(2,6),(4,4)]],
'u':[[(.6,0),(.6,6),(3.6,3.8),(3.6,0)]], 'v':[[(0,6),(2,0),(4,6)],('.',2,4.6)],
'w':[S,arc(2,3,1.8,180,360)], 'x':[[(2,0),(2,6)],[(.2,1.4),(3.8,4.6)],[(.2,4.6),(3.8,1.4)]],
'y':[S,[(0,6),(2,3.4),(4,6)],[(1,1.2),(3,1.2)]], 'z':[[(.4,6),(3.6,6),(.4,0),(3.6,0)],('.',2,-.0)],
}
D={'0':[arc(2,3,2,0,360,32)],'1':[S],'2':[[(1,0),(1,6)],[(3,0),(3,6)]],'3':[[(2,6),(3.8,1),(.2,1),(2,6)]],'4':[[(2,6),(4,3),(2,0),(0,3),(2,6)]],'5':[arc(2,3,2,0,180),S],'6':[[(0,1.5),(4,1.5),(2,5.5),(0,1.5)],('.',2,2.8)],'7':[arc(2,3,2,180,360),S],'8':[arc(2,4.4,1.4,0,360,24),arc(2,1.5,1.4,0,360,24)],'9':[arc(2,4,1.7,0,360,24),[(2,2.3),(2,0)]]}
P={'.':[('.',.8,.3)],',':[[(.6,.8),(.6,-.6)]],'’':[('.',.6,5.6)],'“':[('.',.5,5.6),('.',1.6,5.6)],'”':[('.',.5,5.6),('.',1.6,5.6)],'-':[[(.2,3),(1.8,3)]],'?':[[(.6,1.6),(.6,6)],('.',.6,.3)],'!':[[(.6,1.6),(.6,6)],('.',.6,.3)],':':[('.',.6,1),('.',.6,4)],"'":[('.',.6,5.6)]}
ORDER='qmzvatkeyrnwcioxhupgsdlbfj'
import random
_r=random.Random(5); K=list(G)
while 1:
    M=K[:]; _r.shuffle(M)
    look={'d':'n','u':'n','a':'n'} # shapes that look like some other letter
    if all(a!=b and look.get(b)!=a for a,b in zip(K,M)): break
G={a:G[b] for a,b in zip(K,M)}
U=112;W=30
def shape(parts):
    s=[]
    for p in parts:
        if p[0]=='.': c=(p[1]*U,p[2]*U); r=62; s.append(Polygon([(c[0],c[1]+r),(c[0]+r,c[1]),(c[0],c[1]-r),(c[0]-r,c[1])]))
        else: s.append(LineString([(x*U,y*U) for x,y in p]).buffer(W,cap_style=2,join_style=2,mitre_limit=2.2))
    return unary_union(s)
glyphs={};metrics={};cmap={}
def put(name,parts,chars):
    g=shape(parts); x0,_,x1,_=g.bounds; dx=48-x0
    pen=TTGlyphPen(None)
    for poly in (g.geoms if hasattr(g,'geoms') else [g]):
        for ring,cw in [(poly.exterior,True)]+[(r,False) for r in poly.interiors]:
            pts=[(round(x+dx),round(y)) for x,y in ring.coords][:-1]
            if (ring.is_ccw)==cw: pts=pts[::-1]
            pen.moveTo(pts[0]);[pen.lineTo(q) for q in pts[1:]];pen.closePath()
    glyphs[name]=pen.glyph();metrics[name]=(round(x1-x0+96),48)
    for c in chars: cmap[ord(c)]=name
def blank(n,w): glyphs[n]=TTGlyphPen(None).glyph();metrics[n]=(w,0)
blank('.notdef',300);blank('space',270);cmap[32]='space';cmap[160]='space'
for k,v in G.items(): put(k,v,k+k.upper()+chr(0xE000+ORDER.index(k)))
for i,(k,v) in enumerate(D.items()): put('d'+k,v,k)
for i,(k,v) in enumerate(P.items()): put('p%d'%i,v,k)
fb=FontBuilder(1000,isTTF=True);fb.setupGlyphOrder(list(glyphs));fb.setupCharacterMap(cmap);fb.setupGlyf(glyphs);fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=880,descent=-220);fb.setupNameTable({'familyName':'Aeterno Runes','styleName':'Regular'});fb.setupOS2(sTypoAscender=880,sTypoDescender=-220,usWinAscent=880,usWinDescent=220);fb.setupPost()
fb.font.flavor='woff2';fb.save(Path(__file__).parent.parent/'assets/fonts/aeterno-runes.woff2')
