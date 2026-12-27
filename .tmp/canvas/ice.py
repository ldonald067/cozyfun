# The ice board's pictures. First: node ../icechips/film.mjs dab 0 200 7 0,9; and shower 0 200 7 0,9.
import os,sys,json
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"
def cut(n,t,p,box,k):
    m=json.load(open(f"{R}/icechips/out/{n}-7.json")); W,H=m["W"],m["H"]; x,y,w,h=box
    with open(f"{R}/icechips/out/{n}-7.raw","rb") as r: r.seek(((t-m["from"])*2+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
if __name__=="__main__":
    for p,t in ((0,"before"),(1,"after")):
        cut("dab",62,p,(24,38,100,42),6).save(f"{O}/ice-land-{t}.png")
        cut("shower",150,p,(24,44,100,35),6).save(f"{O}/ice-shower-{t}.png")
    for i,f in enumerate((54,60,68)): cut("dab",f,1,(34,46,80,34),5).save(f"{O}/ice-step-{i}.png")
    ims=[Image.open(f"{O}/ice-{n}.png") for n in ("land-before","land-after","step-0","step-1","step-2","shower-before","shower-after")]
    o=Image.new("RGB",(1240,1000),(60,60,60))
    for im,at in zip(ims,((0,0),(620,0),(0,270),(415,270),(830,270),(0,460),(620,460))): o.paste(im,at)
    o.crop((0,0,1240,680)).save(f"{R}/canvas/contact-ice.png")
