# The owner's pictures: today and three lights, two by two. Animated WebP in full colour: a GIF's 255 colours turned lit grey stone green and purple.
import json,os,sys
from PIL import Image, ImageDraw
D=os.path.dirname(os.path.abspath(__file__)); n=sys.argv[1]; m=json.load(open(f"{D}/out/{n}.json")); W,H,T,N=m["W"],m["H"],m["T"],m["n"]; raw=open(f"{D}/out/{n}.raw","rb").read(); S=4; fr=[]
names=["Today","A: soft glow, goes through walls","B: real light, walls cast shadows","C: like B, in flat pixel-art steps"]
for f in range(20,T):
    a=Image.new("RGB",(2*W*S+6,2*(H*S+20)+6),(24,24,30)); d=ImageDraw.Draw(a)
    for p in range(N):
        k=(f*N+p)*W*H*3; x,y=(p%2)*(W*S+6),(p//2)*(H*S+26); a.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).resize((W*S,H*S),0),(x,y+20)); d.text((x+5,y+5),names[p],fill=(236,236,240))
    fr.append(a)
fr[0].save(f"{D}/out/light-{n}.webp",save_all=True,append_images=fr[1:],duration=50,loop=0,lossless=True,quality=60,method=3)
b=Image.open(f"{D}/out/light-{n}.webp"); b.seek(70); bad=sum(1 for p,q in zip(b.convert("RGB").getdata(),fr[70].getdata()) if p!=q); b.convert("RGB").save(f"{D}/out/{n}-check.png"); print(n,b.n_frames,"frames",os.path.getsize(f"{D}/out/light-{n}.webp")>>10,"KB, wrong pixels",bad)
