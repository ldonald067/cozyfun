# The owner's pictures: today and the three crusts, two by two, full colour. python3 reel.py <scene> x0,y0,x1,y1 scale first last
import json,os,sys
from PIL import Image, ImageDraw
n=sys.argv[1]; b=tuple(map(int,sys.argv[2].split(","))); S=int(sys.argv[3]); f0,f1=int(sys.argv[4]),int(sys.argv[5]); D=".tmp/dust/out/"; m=json.load(open(f"{D}{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f"{D}{n}.raw","rb").read(); w,h=(b[2]-b[0])*S,(b[3]-b[1])*S; fr=[]
names=["Today","A: a soft puff","B: rolls along the ground","C: a splash of grit"]
for f in range(f0,f1):
    a=Image.new("RGB",(2*w+6,2*(h+20)+6),(24,24,30)); d=ImageDraw.Draw(a)
    for p in range(4):
        k=((f-m["from"])*N+p)*W*H*3; x,y=(p%2)*(w+6),(p//2)*(h+26); a.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).crop(b).resize((w,h),0),(x,y+20)); d.text((x+5,y+5),names[p],fill=(236,236,240))
    fr.append(a)
o=f"{D}dust-{n}.webp"; fr[0].save(o,save_all=True,append_images=fr[1:],duration=50,loop=0,lossless=True,quality=50,method=2)
i=Image.open(o); i.seek(int(sys.argv[6])); i.convert("RGB").save(f"{D}reel-{n}.png"); print(n,i.n_frames,"frames",fr[0].size,os.path.getsize(o)>>10,"KB, exact",i.convert("RGB").tobytes()==fr[int(sys.argv[6])].tobytes())
