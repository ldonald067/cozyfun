# The "light" board's pictures, cut from the films in .tmp/light/out (today beside the built light). One PNG pixel is one screen pixel at 4 per cell. python3 light.py [pick]
import os,sys
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=150,84
def frame(n,f,p):
    with open(f"{R}/light/out/final-{n}.raw","rb") as h: h.seek((f*2+p)*W*H*3); return Image.frombytes("RGB",(W,H),h.read(W*H*3))
def cut(n,f,p,box): x,y,w,h=box; return frame(n,f,p).crop((x,y,x+w,y+h)).resize((w*4,h*4),0)
if len(sys.argv)>1:
    fs=[40,52,60,72,85,100]; a=Image.new("RGB",(6*304,3*172))
    for r,n in enumerate(("yard","shower","cave")):
        for i,f in enumerate(fs): a.paste(frame(n,f,1).resize((300,168),0),(i*304,r*172))
    a.save(f"{O}/pick.png")
else:
    for p,t in ((0,"before"),(1,"after")): cut("yard",60,p,(0,8,150,76)).save(f"{O}/light-fire-{t}.png")
    for n,f,box,t in (("shower",85,(62,18,74,62),"meteors"),("cave",85,(30,20,74,62),"lava")):
        a=Image.new("RGB",(598,248),(21,27,44))
        for p in (0,1): a.paste(cut(n,f,p,box),(p*302,0))
        a.save(f"{O}/light-{t}.png")
