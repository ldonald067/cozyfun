# Scratch: stills of a film, the ticks across and the modes down. python3 strip.py <name> x0,y0,x1,y1 scale t,t,...
import json,sys
from PIL import Image
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); S=int(sys.argv[3]); T=list(map(int,sys.argv[4].split(","))); D=".tmp/lavasplash/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f"{D}{n}.raw","rb").read(); w,h=(b[2]-b[0])*S,(b[3]-b[1])*S
o=Image.new("RGB",(len(T)*(w+4),N*(h+4)),(70,70,70))
for i,t in enumerate(T):
    for p in range(N): k=((t-m["from"])*N+p)*W*H*3; o.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).crop(b).resize((w,h),0),(i*(w+4),p*(h+4)))
o.save(f"{D}strip-{n}.png"); print(o.size)
