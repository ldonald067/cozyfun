# The garden pair on the lava board. First: node ../lavasplash/film.mjs garden 0 420 3 8,9 with live/ holding c37a270. Run with "pics" to cut them, or in a folder holding LavaSplash.dc.html and canvas.json with the two blob ids.
import json,os,sys
if sys.argv[1]=="pics":
    from PIL import Image
    R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")); m=json.load(open(R+"/lavasplash/out/garden-3.json")); W,H,N=m["W"],m["H"],m["n"]
    for p,t in ((0,"before"),(1,"after")):
        with open(R+"/lavasplash/out/garden-3.raw","rb") as r: r.seek((240*N+p)*W*H*3); im=Image.frombytes("RGB",(W,H),r.read(W*H*3))
        im.crop((25,34,125,84)).resize((600,300),0).save(f"{R}/canvas/png/lavasplash-garden-{t}.png")
    sys.exit()
was,now=sys.argv[1:3]; OLD,NEW=2350,2700; f="LavaSplash.dc.html"; s=open(f).read(); C='  <div style="background: #151b2c'
def sub(s,a,b): assert s.count(a)==1,(s.count(a),a[:70]); return s.replace(a,b)
i=s.index("Still to fix"); a=s.rindex(C,0,i); e=s.index("</div>\n</x-dc>"); s=s[:a]+s[e:]
i=s.index("Thin lava splashes too"); a=s.rindex(C,0,i); j=s.index("What stays the same"); b=s.rindex(C,0,j); c=s[a:b]
c=sub(c,"Thin lava splashes too","The garden round the pool stands"); c=sub(c,"/_blob/35891566f34727e38e53631c9f1cc97b","/_blob/"+was); c=sub(c,"/_blob/f2c05cb9cc93ab2d8bfe5f49f895b265","/_blob/"+now)
c=sub(c,"One pour of lava on stone. A meteor has gone in, and only violet dust hangs over it.","Nine seconds after a shower. Moss has spread under both banks and is burning white and yellow, with smoke rising."); c=sub(c,"The same moment. Two small orange blobs fly up, one to each side.","The same moment. The pool has settled, and the moss, wood and soil beside it are whole.")
assert c.count("height: 264px")==2; c=c.replace("height: 264px","height: 300px"); p=c.index("<p "); q=c.index(">",p)+1
c=c[:q]+"In a pool dug in bare soil, a shower’s stardust fell down the hole and turned the bed to moss. The moss ran under the garden and caught fire. Now stardust melts when it touches lava. In 96 gardens watched for a minute each, 27 used to burn, and now none do."+c[c.index("</p>",q):]
s=s[:b]+c+s[b:]; s=sub(s,f"width: 1440px; height: {OLD}px",f"width: 1440px; height: {NEW}px"); s=sub(s,f'"height":{OLD}',f'"height":{NEW}'); open(f,"w").write(s)
d=json.loads(open("canvas.json").read()); assert d["boards"][f]["h"]==OLD; d["boards"][f]["h"]=NEW; open("canvas.json","w").write(json.dumps(d,indent=2,ensure_ascii=False)+"\n")
