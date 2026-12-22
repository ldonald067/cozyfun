# Today over the finished light, full colour. python3 finalreel.py <scene> ; also a still of frames 40 and 85
import json,os,sys
from PIL import Image, ImageDraw
D=os.path.dirname(os.path.abspath(__file__))+"/out/"; n=sys.argv[1]; m=json.load(open(f"{D}final-{n}.json")); W,H,T=m["W"],m["H"],m["T"]; raw=open(f"{D}final-{n}.raw","rb").read(); S=5; fr=[]
for f in range(T):
    a=Image.new("RGB",(W*S,2*(H*S+20)+6),(24,24,30)); d=ImageDraw.Draw(a)
    for p in (0,1):
        k=(f*2+p)*W*H*3; y=p*(H*S+26); a.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).resize((W*S,H*S),0),(0,y+20)); d.text((5,y+5),["Today","With the new light"][p],fill=(236,236,240))
    fr.append(a)
fr[0].save(f"{D}new-light-{n}.webp",save_all=True,append_images=fr[1:],duration=50,loop=0,lossless=True,quality=60,method=2)
o=Image.new("RGB",(W*S*2+6,fr[0].height)); o.paste(fr[40],(0,0)); o.paste(fr[85],(W*S+6,0)); o.save(f"{D}final-{n}.png"); print(n,os.path.getsize(f"{D}new-light-{n}.webp")>>10,"KB")
