# Contact sheet: one row per version, columns are moments. python3 sheet.py <scene> x0,y0,x1,y1 scale f1,f2,...
import json,sys
from PIL import Image
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); s=int(sys.argv[3]); fs=list(map(int,sys.argv[4].split(","))); m=json.load(open(f".tmp/crust/out/{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f".tmp/crust/out/{n}.raw","rb").read(); w,h=(b[2]-b[0])*s,(b[3]-b[1])*s
o=Image.new("RGB",(len(fs)*(w+4),N*(h+4)))
for c,f in enumerate(fs):
    for k in range(N): q=((f-m["from"])*N+k)*W*H*3; o.paste(Image.frombytes("RGB",(W,H),raw[q:q+W*H*3]).crop(b).resize((w,h),0),(c*(w+4),k*(h+4)))
o.save(f".tmp/crust/out/sheet-{n}.png"); print(o.size)
