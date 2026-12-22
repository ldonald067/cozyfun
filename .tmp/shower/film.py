# The owner's picture: today beside new, moving. The palette is cut from distinct colours, or the oranges go brown.
import os
from PIL import Image, ImageDraw
D=os.path.dirname(os.path.abspath(__file__)); W,H,T,S=70,140,170,4; raw=open(f"{D}/out/film.raw","rb").read(); fr=[]
for f in range(T):
    a=Image.new("RGB",(2*W*S+6,H*S+20),(24,24,30)); d=ImageDraw.Draw(a)
    for p,t in enumerate(["Today","New"]):
        o=(f*2+p)*W*H*3; a.paste(Image.frombytes("RGB",(W,H),raw[o:o+W*H*3]).resize((W*S,H*S),0),(p*(W*S+6),20)); d.text((p*(W*S+6)+5,5),t,fill=(236,236,240))
    fr.append(a)
u=sorted({(c[0]&0xF8,c[1]&0xF8,c[2]&0xF8) for f in fr[::3] for _,c in f.getcolors(1<<20)}); pal=Image.new("RGB",(len(u),1)); pal.putdata(u); pal=pal.quantize(255)
q=[f.quantize(palette=pal,dither=0) for f in fr]; q[0].save(f"{D}/out/shower-today-vs-new.gif",save_all=True,append_images=q[1:],duration=50,loop=0)
P=[20,45,70,95,125,160]; o=Image.new("RGB",(len(P)*(W*3+4),2*(H*3+4)),(90,90,96))
for i,f in enumerate(P):
    for p in (0,1): k=(f*2+p)*W*H*3; o.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).resize((W*3,H*3),0),(i*(W*3+4),p*(H*3+4)))
o.save(f"{D}/out/stills.png"); print(os.path.getsize(f"{D}/out/shower-today-vs-new.gif")>>10,"KB")
