# Scratch: several sheets side by side. python3 side.py <out> a b c
import sys
from PIL import Image
D=".tmp/lavasplash/out/"; a=[Image.open(f"{D}sheet-{n}.png") for n in sys.argv[2:]]; o=Image.new("RGB",(sum(i.width for i in a),max(i.height for i in a))); x=0
for i in a: o.paste(i,(x,0)); x+=i.width
o.save(f"{D}{sys.argv[1]}.png"); print(o.size)
