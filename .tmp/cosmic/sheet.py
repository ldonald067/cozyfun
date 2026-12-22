# python3 .tmp/cosmic/sheet.py <scene> [f,f,f] [x0,y0,x1,y1] -> out/<scene>.gif, and out/<scene>-stills.png: today over build at those frames.
import json, os, sys
from PIL import Image, ImageDraw
d=os.path.join(os.path.dirname(os.path.abspath(__file__)),"out"); n=sys.argv[1]; m=json.load(open(f"{d}/{n}.json")); W,H,F=m["W"],m["H"],m["frames"]; raw=open(f"{d}/{n}.raw","rb").read()
def im(f,p): o=(f*2+p)*W*H*3; return Image.frombytes("RGB",(W,H),raw[o:o+W*H*3])
S=4; fr=[]
for f in range(F):
    a=Image.new("RGB",(2*W*S+8,H*S+20),(28,28,34)); dr=ImageDraw.Draw(a)
    for p in (0,1): a.paste(im(f,p).resize((W*S,H*S),0),(p*(W*S+8),20)); dr.text((p*(W*S+8)+5,4),["Today","Build"][p]+f"  {f/20:.1f}s",fill=(235,235,240))
    fr.append(a.quantize(128))
fr[0].save(f"{d}/{n}.gif",save_all=True,append_images=fr[1:],duration=50,loop=0)
picks=[int(x) for x in sys.argv[2].split(",")] if len(sys.argv)>2 else [F//6*k for k in range(1,6)]
box=tuple(int(x) for x in sys.argv[3].split(",")) if len(sys.argv)>3 else (0,0,W,H); w,h=box[2]-box[0],box[3]-box[1]; z=max(1,min(10,1900//(len(picks)*w)))
o=Image.new("RGB",(len(picks)*(w*z+4),2*(h*z+4)),(90,90,96))
for i,f in enumerate(picks):
    for p in (0,1): o.paste(im(f,p).crop(box).resize((w*z,h*z),0),(i*(w*z+4),p*(h*z+4)))
o.save(f"{d}/{n}-stills.png"); print(n,o.size,"zoom",z,"frames",picks)
