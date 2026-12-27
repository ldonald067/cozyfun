# Scratch: one mode, moments in a grid. python3 strip.py <name> <mode column> x0,y0,x1,y1 scale t,t,t cols
import json,sys
from PIL import Image
n,p=sys.argv[1],int(sys.argv[2]); b=tuple(map(int,sys.argv[3].split(","))); S=int(sys.argv[4]); ts=list(map(int,sys.argv[5].split(","))); C=int(sys.argv[6]); D=".tmp/pondcrown/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; w,h=(b[2]-b[0])*S,(b[3]-b[1])*S
o=Image.new("RGB",(C*(w+4),-(-len(ts)//C)*(h+4)),(70,70,70))
with open(f"{D}{n}.raw","rb") as r:
    for j,t in enumerate(ts): r.seek(((t-m["from"])*N+p)*W*H*3); o.paste(Image.frombytes("RGB",(W,H),r.read(W*H*3)).crop(b).resize((w,h),0),((j%C)*(w+4),(j//C)*(h+4)))
o.save(f"{D}strip.png"); print(o.size)
