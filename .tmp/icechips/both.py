# Scratch: two sheets, one over the other. python3 both.py a b
import sys
from PIL import Image
D=".tmp/icechips/out/"; a=[Image.open(f"{D}sheet-{s}-7.png") for s in sys.argv[1:3]]; o=Image.new("RGB",(a[0].width,a[0].height+a[1].height+8),(200,60,60)); o.paste(a[0],(0,0)); o.paste(a[1],(0,a[0].height+8)); o.save(D+"both.png")
