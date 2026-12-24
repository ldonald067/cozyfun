# Scratch: each kind's dry head, today above and the sample below, 9x. From films made at tick 0.
import json
from PIL import Image, ImageDraw
D=".tmp/seedshake/out/"; L=[("Cornflower",7,80,61),("Poppy",12,9,61),("Daisy",19,67,60),("Sunflower",12,67,59),("Tulip",3,93,62),("Lavender",12,45,61),("Bluebell",11,55,60),("Cosmos",10,81,59)]; S=9; w,h=15,20
o=Image.new("RGB",(8*(w*S+6)+60,2*(h*S+6)+18),(24,24,30)); d=ImageDraw.Draw(o); d.text((6,90),"Today",fill=(236,236,240)); d.text((6,280),"Fuller",fill=(236,236,240))
for i,(n,g,x,y) in enumerate(L):
    N=json.load(open(f"{D}shower-{g}.json"))["n"]; raw=open(f"{D}shower-{g}.raw","rb"); d.text((60+i*(w*S+6)+4,3),n,fill=(236,236,240))
    for p in (0,1):
        raw.seek(p*150*84*3); im=Image.frombytes("RGB",(150,84),raw.read(150*84*3)); o.paste(im.crop((x-7,y-8,x-7+w,y-8+h)).resize((w*S,h*S),0),(60+i*(w*S+6),18+p*(h*S+6)))
o.save(D+"heads.png"); print(o.size)
