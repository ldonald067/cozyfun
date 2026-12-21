import json
from PIL import Image, ImageDraw
d=".tmp/review-1221/strips/"; m=json.load(open(d+"m3.json")); W,H,S,sh=m["CW"],m["H"],m["S"],m["shots"]; raw=open(d+"m3.raw","rb").read()
s=Image.new("RGB",(len(sh)*(W*S+6),2*(H*S+20)),(40,40,46)); dr=ImageDraw.Draw(s)
for p,l in enumerate(["Today","Mock: rocks fall through sparks"]):
    for f,t in enumerate(sh):
        o=(p*len(sh)+f)*W*H*3; im=Image.frombytes("RGB",(W,H),raw[o:o+W*H*3]).resize((W*S,H*S),Image.NEAREST)
        x,y=f*(W*S+6),p*(H*S+20); s.paste(im,(x,y+20)); dr.text((x+4,y+4),f"{l if f==0 else ''} {t/20:.1f}s",fill=(235,235,240))
s.save(d+"meteor-today-vs-mock.png")
