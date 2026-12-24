# Scratch: the live-site photographs on one sheet. python3 onsite.py <name>
import sys
from PIL import Image
D=".tmp/seedshake/out/"; n=sys.argv[1]; o=Image.new("RGB",(5*224,4*172),(70,70,70))
for k in range(20): o.paste(Image.open(f"{D}onsite-{n}-{k}.png").convert("RGB").resize((220,168),0),((k%5)*224,(k//5)*172))
o.save(f"{D}onsite-{n}.png")
