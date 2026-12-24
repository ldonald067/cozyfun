# A contact sheet: rows are modes, columns are frames. python3 sheet.py <scene> x0,y0,x1,y1 scale f,f,f
import json,sys
from PIL import Image
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); S=int(sys.argv[3]); fs=list(map(int,sys.argv[4].split(","))); D=".tmp/shake/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f"{D}{n}.raw","rb").read(); w,h=(b[2]-b[0])*S,(b[3]-b[1])*S
a=Image.new("RGB",(len(fs)*(w+4),N*(h+4)),(90,90,90))
for i,f in enumerate(fs):
    for p in range(N): k=((f-m["from"])*N+p)*W*H*3; a.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).crop(b).resize((w,h),0),(i*(w+4),p*(h+4)))
a.save(f"{D}sheet-{n}.png"); print(a.size)
