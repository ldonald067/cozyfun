# The owner's film: today and the three samples, two by two, full colour. python3 reel.py <name> x0,y0,x1,y1 scale first last still
import json,os,sys
from PIL import Image, ImageDraw
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); S=int(sys.argv[3]); f0,f1=int(sys.argv[4]),int(sys.argv[5]); D=".tmp/lavasplash/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f"{D}{n}.raw","rb").read(); w,h=(b[2]-b[0])*S,(b[3]-b[1])*S; fr=[]
names=json.loads(sys.argv[7]) if len(sys.argv)>7 else ["Today","A: low ring, spreads wide","B: tall splash","C: thick banks"]
names=["Today","Mix 1: blobs fly, then the big one","Mix 2: the crown throws the blobs, then the big one"]
for f in range(f0,f1,2):
    a=Image.new("RGB",(2*w+6,2*(h+20)+6),(24,24,30)); d=ImageDraw.Draw(a)
    for p in range(N):
        k=((f-m["from"])*N+p)*W*H*3; x,y=((w+6)//2,0) if p==0 else ((p-1)*(w+6),h+26); a.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).crop(b).resize((w,h),0),(x,y+20)); d.text((x+5,y+5),names[p],fill=(236,236,240))
    fr.append(a)
o=f"{D}lavamix-{n}.webp"; fr[0].save(o,save_all=True,append_images=fr[1:],duration=100,loop=0,lossless=True,quality=50,method=2)
i=Image.open(o); s=int(sys.argv[6]); i.seek(s); i.convert("RGB").save(f"{D}mixreel-{n}.png"); print(n,i.n_frames,"frames",fr[0].size,os.path.getsize(o)>>10,"KB, exact",i.convert("RGB").tobytes()==fr[s].tobytes())
