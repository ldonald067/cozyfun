# The seeds board's pictures. First: node ../seedshake/film2.mjs shower 0 190 19 0,9 74 small, and the same with 0 1 for gardens 7 12 3 11 10.
import os
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); O=f"{R}/canvas/png"; W,H=150,84
def cut(g,t,p,box,k):
    x,y,w,h=box
    with open(f"{R}/seedshake/out/shower-{g}.raw","rb") as r: r.seek((t*2+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
    return im.crop((x,y,x+w,y+h)).resize((w*k,h*k),0)
# Eight dry heads in a row, one of each flower, 10x. Each head's column and row in its garden.
L=[(7,80,61),(12,9,61),(19,67,60),(12,67,59),(3,93,62),(12,45,61),(11,55,60),(10,81,59)]
for p,t in ((0,"before"),(1,"after")):
    o=Image.new("RGB",(1240,150),(13,18,32))
    for i,(g,x,y) in enumerate(L): o.paste(cut(g,0,p,(x-7,y-8,15,15),10),(i*155+2,0))
    o.save(f"{O}/seeds-heads-{t}.png")
    cut(19,74,p,(24,34,100,45),6).save(f"{O}/seeds-land-{t}.png")
for i,f in enumerate((64,68,74)): cut(19,f,1,(50,30,50,40),8).save(f"{O}/seeds-step-{i}.png")
