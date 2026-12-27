# The lava board's pictures. First: node ../lavasplash/film.mjs dab 0 170 7 0,9; and garden 0 420 7 0,9.
import os,json
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; THIN=70
def cut(n,t,p,box,k):
    m=json.load(open(f"{R}/lavasplash/out/{n}-7.json")); W,H,N=m["W"],m["H"],m["n"]; x,y,w,h=box
    with open(f"{R}/lavasplash/out/{n}-7.raw","rb") as r: r.seek(((t-m["from"])*N+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
if __name__=="__main__":
    for p,t in ((0,"before"),(1,"after")):
        cut("garden",86,p,(25,18,100,52),6).save(f"{O}/lavasplash-land-{t}.png")
        # small 0 200 7 8,9: 8 is the first splash, 9 the one that fits its pool.
        cut("small",190,p,(24,46,100,32),6).save(f"{O}/lavasplash-rim-{t}.png")
    # One thin pour on the ground (film.mjs pour1s 0 200 7 8,9): 8 is the game before thin lava splashed.
    for p,t in ((0,"before"),(1,"after")): cut("pour1s",THIN,p,(25,26,100,44),6).save(f"{O}/lavasplash-thin-{t}.png")
    for i,f in enumerate((60,72,100)): cut("dab",f,1,(35,30,80,50),5).save(f"{O}/lavasplash-step-{i}.png")
    ims=[Image.open(f"{O}/lavasplash-{n}.png") for n in ("land-before","land-after","step-0","step-1","step-2","rim-before","rim-after","thin-before","thin-after")]
    o=Image.new("RGB",(1240,1080),(60,60,60))
    for im,at in zip(ims,((0,0),(620,0),(0,330),(415,330),(830,330),(0,600),(620,600),(0,810),(620,810))): o.paste(im,at)
    o.save(f"{R}/canvas/contact-lavasplash.png")
