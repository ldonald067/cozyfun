# The owner's pictures: one GIF per scene, today beside new, and the shower options. The palette is cut from DISTINCT colours, not from
# pixel counts: weighted by area the dark night takes every slot and the oranges come out brown.
import json, os, sys
from PIL import Image, ImageDraw
from concurrent.futures import ProcessPoolExecutor
R="./.tmp/cosmic"; S=4
def save(frames, path):
    seen=set()
    for f in frames[::3]:
        for _,c in f.getcolors(1<<20): seen.add((c[0]&0xF8,c[1]&0xF8,c[2]&0xF8))
    u=sorted(seen); pal=Image.new("RGB",(len(u),1)); pal.putdata(u); pal=pal.quantize(255)
    q=[f.quantize(palette=pal,dither=0) for f in frames]
    q[0].save(path,save_all=True,append_images=q[1:],duration=50,loop=0)
    worst=0
    a,b=frames[len(frames)//3],q[len(frames)//3].convert("RGB")
    for x,y in zip(a.getdata(),b.getdata()): worst=max(worst,max(abs(i-j) for i,j in zip(x,y)))
    return f"{os.path.basename(path)} {len(u)} colours, worst channel error {worst}, {os.path.getsize(path)>>10} KB"
def scene(n):
    m=json.load(open(f"{R}/out/{n}.json")); W,H=m["W"],m["H"]; raw=open(f"{R}/out/{n}.raw","rb").read(); fr=[]
    for f in range(m["frames"]):
        a=Image.new("RGB",(2*W*S+6,H*S+20),(24,24,30)); d=ImageDraw.Draw(a)
        for p in (0,1):
            o=(f*2+p)*W*H*3; a.paste(Image.frombytes("RGB",(W,H),raw[o:o+W*H*3]).resize((W*S,H*S),0),(p*(W*S+6),20)); d.text((p*(W*S+6)+5,5),["Today","New"][p],fill=(236,236,240))
        fr.append(a)
    return save(fr,f"{R}/show/{n}.gif")
def shower(_):
    W,H,T=70,140,150; raw=open(f"{R}/out/shower.raw","rb").read(); fr=[]
    for f in range(T):
        a=Image.new("RGB",(3*W*S+12,H*S+20),(24,24,30)); d=ImageDraw.Draw(a)
        for p,t in enumerate(["Today's rule","A: falls as one fireball","B: strings out"]):
            o=(f*3+p)*W*H*3; a.paste(Image.frombytes("RGB",(W,H),raw[o:o+W*H*3]).resize((W*S,H*S),0),(p*(W*S+6),20)); d.text((p*(W*S+6)+5,5),t,fill=(236,236,240))
        fr.append(a)
    fr[70].save(f"{R}/show/shower-frame.png"); return save(fr,f"{R}/show/shower-options.gif")
if __name__=="__main__":
    with ProcessPoolExecutor(5) as p:
        jobs=[p.submit(scene,n) for n in ("stardust","meteor","rocket","shell")]+[p.submit(shower,0)]
        for j in jobs: print(j.result())
