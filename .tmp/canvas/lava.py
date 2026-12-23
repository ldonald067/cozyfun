# The "new rock cools" board's pictures, cut from the film .tmp/crust/final.mjs makes (three pictures a tick: before, mock, built).
import os
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=150,84
def cut(f,p,box,k):
    x,y,w,h=box
    with open(f"{R}/crust/out/final-pond.raw","rb") as r: r.seek((f*3+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
for p,t in ((0,"before"),(2,"after")): cut(64,p,(0,8,150,76),4).save(f"{O}/lava-pond-{t}.png")
for f,t in ((58,"born"),(88,"cooling"),(128,"settled")): cut(f,2,(17,34,72,50),5).save(f"{O}/lava-{t}.png")
a=Image.new("RGB",(1220,304+260))
for i,t in enumerate(("before","after")): a.paste(Image.open(f"{O}/lava-pond-{t}.png"),(i*620,0))
for i,t in enumerate(("born","cooling","settled")): a.paste(Image.open(f"{O}/lava-{t}.png"),(i*380,310))
a.save(f"{O}/lava-check.png")
