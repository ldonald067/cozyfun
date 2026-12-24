# The sand board's pictures. First: node ../sandring/film.mjs dab 20 140 7 0,9; and shower 20 150 7 0,9.
import os,sys,json
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"
def cut(n,t,p,box,k):
    m=json.load(open(f"{R}/sandring/out/{n}-7.json")); W,H=m["W"],m["H"]; x,y,w,h=box
    with open(f"{R}/sandring/out/{n}-7.raw","rb") as r: r.seek(((t-m["from"])*2+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
if __name__=="__main__":
    for p,t in ((0,"before"),(1,"after")):
        cut("dab",62,p,(25,30,100,45),6).save(f"{O}/sand-land-{t}.png")
        cut("shower",168,p,(25,40,100,35),6).save(f"{O}/sand-dent-{t}.png")
    for i,f in enumerate((58,72,84)): cut("dab",f,1,(35,33,80,40),5).save(f"{O}/sand-step-{i}.png")
