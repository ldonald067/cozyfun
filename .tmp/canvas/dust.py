# The dust board's pictures, cut from the films .tmp/dust/final.mjs makes (three pictures a tick: before, mock, built).
import os
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=150,84
def cut(n,start,f,p,box,k):
    x,y,w,h=box
    with open(f"{R}/dust/out/final-{n}.raw","rb") as r: r.seek(((f-start)*3+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
for p,t in ((0,"before"),(2,"after")): cut("yard",40,68,p,(0,16,150,68),4).save(f"{O}/dust-shower-{t}.png")
for i,(t,f) in enumerate((("soil",46),("sand",60),("stone",74),("moss",84),("ice",102))): cut("ground",20,f,2,(i*30,54,30,24),8).save(f"{O}/dust-on-{t}.png")
cut("yard",40,156,2,(0,44,75,32),8).save(f"{O}/dust-hill.png"); cut("yard",40,176,2,(75,38,75,32),8).save(f"{O}/dust-boulder.png")
