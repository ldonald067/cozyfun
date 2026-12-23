# The owner's film: today, the first build, the fuller one. python3 showreel.py <name> x0,y0,x1,y1 scale first last still
import json,os,sys
from PIL import Image, ImageDraw
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); S=int(sys.argv[3]); f0,f1=int(sys.argv[4]),int(sys.argv[5]); D=".tmp/pond/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f"{D}{n}.raw","rb").read(); w,h=(b[2]-b[0])*S,(b[3]-b[1])*S; fr=[]
names=["Live game today","The version I showed you","More violet"]
for f in range(f0,f1,2):
    a=Image.new("RGB",(3*w+12,h+20),(24,24,30)); d=ImageDraw.Draw(a)
    for p in range(3):
        k=((f-m["from"])*N+p)*W*H*3; x=p*(w+6); a.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).crop(b).resize((w,h),0),(x,20)); d.text((x+5,5),names[p],fill=(236,236,240))
    fr.append(a)
o=f"{D}{n}.webp"; fr[0].save(o,save_all=True,append_images=fr[1:],duration=100,loop=0,lossless=True,quality=50,method=2)
i=Image.open(o); s=int(sys.argv[6]); i.seek(s); i.convert("RGB").save(f"{D}reel-{n}.png"); print(n,i.n_frames,"frames",fr[0].size,os.path.getsize(o)>>10,"KB, exact",i.convert("RGB").tobytes()==fr[s].tobytes())
