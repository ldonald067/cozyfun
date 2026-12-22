# The "cosmic four" board's pictures, cut from the films in .tmp/cosmic/out and .tmp/shower/out: before beside now. One PNG pixel is one screen pixel at 4 per cell.
import os, json, sys
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=110,90
def frame(n,f,p):
    raw=open(f"{R}/cosmic/out/{n}.raw","rb").read(); o=(f*2+p)*W*H*3; return Image.frombytes("RGB",(W,H),raw[o:o+W*H*3])
def pair(n,f,box,out):
    a=Image.new("RGB",(338,170),(21,27,44))
    for p in (0,1): a.paste(frame(n,f,p).crop(box).resize((167,170),0),(p*171,0))
    a.save(f"{O}/{out}.png")
if len(sys.argv)>1:
    a=Image.new("RGB",(4*(W*3+4),4*(H*3+4)))
    for r,(n,fs) in enumerate([("stardust",[20,45,70,100]),("shell",[10,18,26,36])]):
        for i,f in enumerate(fs):
            for p in (0,1): a.paste(frame(n,f,p).resize((W*3,H*3),0),(i*(W*3+4),(r*2+p)*(H*3+4)))
    a.save(f"{O}/pick.png")
else:
    B=json.load(open(f"{R}/canvas/cosmic-picks.json"))
    for n,(f,x,y) in B.items(): pair(n,f,(x,y,x+42,y+42),f"new-{n}")
