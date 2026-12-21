import sys,glob,os
from PIL import Image, ImageDraw
z=int(sys.argv[1]); names=sys.argv[2:]
ims=[Image.open(f".tmp/canvas/png/{n}.png").convert("RGB") for n in names]
cols=max(1,1500//(max(i.width for i in ims)*z+10)); rows=-(-len(ims)//cols); cw=max(i.width for i in ims)*z+10; ch=max(i.height for i in ims)*z+24
o=Image.new("RGB",(cols*cw,rows*ch),(60,60,66)); d=ImageDraw.Draw(o)
for k,(n,i) in enumerate(zip(names,ims)):
    x,y=k%cols*cw+5,k//cols*ch; d.text((x,y+4),n,fill=(255,255,255)); o.paste(i.resize((i.width*z,i.height*z),0),(x,y+18))
o.save(".tmp/canvas/contact.png"); print(o.size)
