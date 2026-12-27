# Brings the lava board up to the two fixes that followed it. Run in a folder holding LavaSplash.dc.html and canvas.json. Pictures: lavasplash.py.
import json
OLD,NEW=1750,2350
def sub(s,a,b): assert s.count(a)==1,(s.count(a),a[:70]); return s.replace(a,b)
f="LavaSplash.dc.html"; s=open(f).read()
for a,b in (("4fdf2eaec46c11a3e7e84cc1afa7a50b","942a14b9aac17df3e38213390a154ff8"),("8fc3a7252555883e29e68bf4a1dfb023","16e397a3f7ee1523322195ba73e3b59a"),("feb38ecb17d7c38d9e5e4c273063cba8","64c7636528a93309b347f84090b21ebd"),("9298f9a190fb5ebde521c69309d9df82","4901280855ba91bbf63b0a22be495b36")): s=sub(s,a,b)
s=sub(s,f"width: 1440px; height: {OLD}px",f"width: 1440px; height: {NEW}px"); s=sub(s,f'"height":{OLD}',f'"height":{NEW}')
i=s.index("Seventeen seconds after the shower"); a=s.rindex('  <div style="background: #151b2c',0,i); j=s.index("What stays the same"); b=s.rindex('  <div style="background: #151b2c',0,j); old=s[a:b]
def card(head,was,now,altw,altn,h,text):
    c=sub(old,"Seventeen seconds after the shower",head); c=sub(c,"/_blob/799eeb544e9075a21d497e5ab3f8199b","/_blob/"+was); c=sub(c,"/_blob/e453b36b118192ba311b93eabdf40848","/_blob/"+now)
    c=sub(c,"The pool of lava, flat, with moss on one side and wood on the other.",altw); c=sub(c,"The same pool, settled again, with a little dark rock on both banks. The moss and wood are unharmed.",altn)
    assert c.count("height: 192px")==2; c=c.replace("height: 192px",f"height: {h}px"); p=c.index("<p "); q=c.index(">",p)+1; return c[:q]+text+c[c.index("</p>",q):]
s=s[:a]+card("A small pool keeps its lava","c612b5cf0fa576607060b9ca6b4b3654","95b4da2bbe5154a6d265af09f3d0acae","A small pool in stone after a landing, with dark rubble on both rims.","The same pool after the same landing. Its rims are clean and the lava heaps a little higher.",192,"In the first version, blobs that cleared the edge landed as rock. Now they fly steeper in a small pool, so they come down in the lava and melt back in. A small meteor used to turn 29 squares to rock, and now it turns about one.")+card("Thin lava splashes too","35891566f34727e38e53631c9f1cc97b","f2c05cb9cc93ab2d8bfe5f49f895b265","One pour of lava on stone. A meteor has gone in, and only violet dust hangs over it.","The same moment. Two small orange blobs fly up, one to each side.",264,"One press of the brush pours lava only one to three squares deep, and it used to swallow a meteor. Now the thinnest lava throws two small blobs, a little more adds a big one, and five squares deep gives the full splash.")+s[b:]
s=sub(s,"A narrow crack, or lava less than five squares deep, still takes a meteor quietly. The blobs never go through a roof or a wall, and they set nothing alight as they fly.","A narrow crack still takes a meteor quietly. The blobs never go through a roof or a wall, and they set nothing alight as they fly.")
j=s.index("What stays the same"); b=s.rindex('  <div style="background: #151b2c',0,j); e=s.index("</div>\n</x-dc>"); last=s[b:e]
todo=sub(last,"What stays the same","Still to fix"); p=todo.index("<p "); q=todo.index(">",p)+1
todo=todo[:q]+"When a big shower lands in a pool dug in bare soil, its stardust can turn the bed to moss. The moss spreads under the garden and can catch fire. It went wrong in 15 of 48 gardens within a minute, and in 4 of 48 before lava splashed."+todo[todo.index("</p>",q):]
s=s[:e]+todo+s[e:]; open(f,"w").write(s)
c=open("canvas.json").read(); d=json.loads(c); assert d["boards"][f]["h"]==OLD; d["boards"][f]["h"]=NEW; open("canvas.json","w").write(json.dumps(d,indent=2,ensure_ascii=False)+"\n")
