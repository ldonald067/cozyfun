# Scratch: frames of a film, a row a moment, a column a mode. python3 sheet.py <name> x0,y0,x1,y1 scale t,t,t
import json,sys
from PIL import Image
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); S=int(sys.argv[3]); ts=list(map(int,sys.argv[4].split(","))); D=".tmp/lavasplash/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; w,h=(b[2]-b[0])*S,(b[3]-b[1])*S
o=Image.new("RGB",(N*(w+4),len(ts)*(h+4)),(70,70,70))
with open(f"{D}{n}.raw","rb") as r:
    for j,t in enumerate(ts):
        for p in range(N): r.seek(((t-m["from"])*N+p)*W*H*3); o.paste(Image.frombytes("RGB",(W,H),r.read(W*H*3)).crop(b).resize((w,h),0),(p*(w+4),j*(h+4)))
o.save(f"{D}sheet-{n}.png"); print(o.size)
