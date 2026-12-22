# One reel for the owner: the four scenes in a 2x2 grid, each Today | Build, looped to the longest.
import json, os
from PIL import Image, ImageDraw
d="./.tmp/cosmic/out"; names=["stardust","meteor","rocket","shell"]; label={"stardust":"Stardust","meteor":"Meteor","rocket":"Rocket volley","shell":"Shell (left), star shell (right)"}
D={n:(json.load(open(f"{d}/{n}.json")),open(f"{d}/{n}.raw","rb").read()) for n in names}; W,H,S=110,90,4; CW,CH=2*W*S+6,H*S+22; F=max(m["frames"] for m,_ in D.values()); fr=[]
for f in range(F):
    a=Image.new("RGB",(2*CW+14,2*CH+10),(24,24,30)); dr=ImageDraw.Draw(a)
    for i,n in enumerate(names):
        m,raw=D[n]; g=min(f,m["frames"]-1); X,Y=(i%2)*(CW+14),(i//2)*(CH+10)
        for p in (0,1):
            o=(g*2+p)*W*H*3; a.paste(Image.frombytes("RGB",(W,H),raw[o:o+W*H*3]).resize((W*S,H*S),0),(X+p*(W*S+6),Y+22)); dr.text((X+p*(W*S+6)+5,Y+6),f"{label[n]}: {['today','new'][p]}",fill=(236,236,240))
    fr.append(a.quantize(160))
fr[0].save("./.tmp/cosmic/show/today-vs-new.gif",save_all=True,append_images=fr[1:],duration=50,loop=0)
fr[45].convert("RGB").save("./.tmp/cosmic/show/frame45.png")
