import os,sys
from PIL import Image, ImageDraw
d=os.path.join(os.path.dirname(os.path.abspath(__file__)),"out"); raw=open(f"{d}/shower.raw","rb").read(); W,H,T,S=70,140,150,4
im=lambda f,p: Image.frombytes("RGB",(W,H),raw[(f*3+p)*W*H*3:(f*3+p+1)*W*H*3])
names=["Today's rule","A: falls as one mass","B: strings out"]; fr=[]
for f in range(T):
    a=Image.new("RGB",(3*(W*S+8),H*S+20),(28,28,34)); dr=ImageDraw.Draw(a)
    for p in range(3): a.paste(im(f,p).resize((W*S,H*S),0),(p*(W*S+8),20)); dr.text((p*(W*S+8)+5,4),names[p],fill=(235,235,240))
    fr.append(a.quantize(128))
fr[0].save(f"{d}/shower.gif",save_all=True,append_images=fr[1:],duration=50,loop=0)
picks=[10,24,50,90,128]; Z=3; o=Image.new("RGB",(len(picks)*(3*W*Z//2+12),0+3*0+H*Z//2*1+4),(90,90,96)); o=Image.new("RGB",(len(picks)*(W*Z+4),3*(H*Z+4)),(90,90,96))
for i,f in enumerate(picks):
    for p in range(3): o.paste(im(f,p).resize((W*Z,H*Z),0),(i*(W*Z+4),p*(H*Z+4)))
o.save(f"{d}/shower-stills.png")
