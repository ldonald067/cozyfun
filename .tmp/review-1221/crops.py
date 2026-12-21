import json
from PIL import Image
d=".tmp/review-1221/strips/"
def cell(n,f,box,k=14):
    m=json.load(open(d+n+".json")); W,H=m["W"],m["H"]; raw=open(d+n+".raw","rb").read()
    return Image.frombytes("RGB",(W,H),raw[f*W*H*3:(f+1)*W*H*3]).crop(box).resize(((box[2]-box[0])*k,(box[3]-box[1])*k),Image.NEAREST)
ims=[cell("stardust",1,(38,6,72,32)),cell("meteor",0,(64,6,98,32)),cell("meteor",2,(64,14,98,40)),cell("spark",2,(38,46,72,72))]
w=sum(i.width for i in ims)+8*3; s=Image.new("RGB",(w,ims[0].height),(60,60,66)); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+8
s.save(d+"closeups.png")
