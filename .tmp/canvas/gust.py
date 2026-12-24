# The gust board's pictures, cut from two films. First: node ../shake/film.mjs shower 50 60 24 0,9; the same for path 60 50 23.
import os
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=150,84
def cut(n,start,t,p,box,k):
    x,y,w,h=box
    with open(f"{R}/shake/out/{n}.raw","rb") as r: r.seek(((t-start)*2+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
for p,t in ((0,"before"),(1,"after")):
    cut("shower-24",50,84,p,(0,14,150,62),4).save(f"{O}/gust-shower-{t}.png"); cut("path-23",60,82,p,(0,14,150,62),4).save(f"{O}/gust-path-{t}.png")
for i,f in enumerate((66,78,94)): cut("shower-24",50,f,1,(28,22,50,40),8).save(f"{O}/gust-step-{i+1}.png")
