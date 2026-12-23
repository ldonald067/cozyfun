# The ink board's pictures, cut from the films .tmp/pond/show.mjs makes (three pictures a tick: before, first build, built).
import os
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=150,84
def cut(n,f,p,box,k):
    x,y,w,h=box
    with open(f"{R}/pond/out/{n}.raw","rb") as r: r.seek((f*3+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
for p,t in ((0,"before"),(2,"after")):
    cut("show-pond-7",196,p,(0,16,150,68),4).save(f"{O}/ink-dab-{t}.png"); cut("show-shower-7",196,p,(0,16,150,68),4).save(f"{O}/ink-shower-{t}.png")
for i,f in enumerate((82,110,150)): cut("show-pond-7",f,2,(33,40,50,40),8).save(f"{O}/ink-step-{i+1}.png")
