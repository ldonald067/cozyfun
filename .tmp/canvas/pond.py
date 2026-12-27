# The pond board's pictures. First: node ../pondcrown/film.mjs dab 36 150 7 0,9; and shower 36 330 7 0,9.
import os,json
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"
def cut(n,t,p,box,k):
    m=json.load(open(f"{R}/pondcrown/out/{n}-7.json")); W,H,N=m["W"],m["H"],m["n"]; x,y,w,h=box
    with open(f"{R}/pondcrown/out/{n}-7.raw","rb") as r: r.seek(((t-m["from"])*N+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
if __name__=="__main__":
    for p,t in ((0,"before"),(1,"after")):
        cut("shower",64,p,(25,20,100,52),6).save(f"{O}/pond-land-{t}.png")
        cut("shower",350,p,(25,48,100,32),6).save(f"{O}/pond-later-{t}.png")
    for i,f in enumerate((58,66,82)): cut("dab",f,1,(35,20,80,50),5).save(f"{O}/pond-step-{i}.png")
    ims=[Image.open(f"{O}/pond-{n}.png") for n in ("land-before","land-after","step-0","step-1","step-2","later-before","later-after")]
    o=Image.new("RGB",(1240,860),(60,60,60))
    for im,at in zip(ims,((0,0),(620,0),(0,330),(415,330),(830,330),(0,600),(620,600))): o.paste(im,at)
    o.save(f"{R}/canvas/contact-pond.png")
