# Adds the "Meteor dust" board under the lava board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: dust.py.
import json
i=json.load(open("canvas.json")); assert "Dust.dc.html" not in i["boards"]; H=1720; T="A meteor rolls dust out where it lands"
i["boards"]["Dust.dc.html"]={"x":4560,"y":7200,"w":1440,"h":H,"title":T}; i["order"].append("Dust.dc.html")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Lava.dc.html").read(); O="New rock cools from the outside in"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1440')==1; tail=tail.replace('"height":1440',f'"height":{H}')
pic=lambda cap,b,alt,w,h,after="":f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">{after}
      </div>'''
say=lambda t:f'\n        <p style="{TXT}">{t}</p>'
on=lambda cap,b,alt:pic(cap,b,alt,240,192)
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 23 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A landing now throws something up. You picked this one, “rolls outward”, from three moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A shower on sand</div>
    <div style="display: flex; gap: 20px">
{pic("Before","aad90e2fdc7a0c53753911a1456f74ab","Stardust falls onto flat sand after a meteor shower. Nothing else marks where the rocks landed.",600,272)}
{pic("After","c7e384e8bfb430b8c1645e06cb3ae4e3","The same moment. A low bank of pale sandy dust spreads to both sides under the stardust.",600,272)}
    </div>
    <p style="{TXT}">The dust spreads both ways along the ground, stays low so it never hides the stardust, and is gone in about two seconds.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">The colour of whatever was hit</div>
    <div style="display: flex; justify-content: space-between">
{on("Soil","9703a31c59bf8cdc38a40529a4a1bb76","Dull brown dust over dark soil.")}
{on("Sand","04ac8339a7ba8d932f91e0b4e2886777","Tan dust over yellow sand.")}
{on("Stone","db2c90bc9c37706aff32476c2b44e885","Warm grey dust over grey stone.")}
{on("Moss","3548fabe7bb8cfe6f12003435dc7af16","Pale green dust over moss, with stardust and embers where the rock hit.")}
{on("Ice","ea4a1f11a0afedee705bb66fbccb8a3b","White dust over pale blue ice.")}
    </div>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">It follows the ground</div>
    <div style="display: flex; gap: 20px">
{pic("Over a hill","430b857b510a21de02db79ca95ee3a47","Brown dust runs down both sides of a small soil hill.",600,256)}
{pic("On a boulder","d00e3613d594d0c34db640bdacdd44b7","Grey dust reaches both edges of a boulder and stops there.",600,256)}
    </div>
    <p style="{TXT}">It climbs a gentle slope, and stops at a wall or at the edge of a drop.</p>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">Where it shows</div>
    <p style="{TXT}">Anywhere solid, and along the bottom of an empty tray. Water, oil and lava swallow a meteor without any dust. Fire and lava nearby light the dust up. Nothing about how the game plays changed.</p>
  </div>
</div>
'''
open("Dust.dc.html","w").write(top+body+tail)
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing throws up a brief puff of dust from whatever it hits.","A landing shakes loose petals and pollen from the flowers beside it.")
r=sub(r,"21 Dec: a burning tail. 22 Dec: a dab comes down as a shower and lights the ground below it. 23 Dec: leaves hot rock in water.","21 Dec: a burning tail. 22 Dec: comes down as a shower and lights the ground. 23 Dec: leaves hot rock in water, and rolls dust out where it lands.")
open("Roster.dc.html","w").write(r)
