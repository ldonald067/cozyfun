# Adds the "New rock cools" board under the light board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: lava.py.
import json
i=json.load(open("canvas.json")); assert "Lava.dc.html" not in i["boards"]; H=1440
i["boards"]["Lava.dc.html"]={"x":4560,"y":5640,"w":1440,"h":H,"title":"New rock cools from the outside in"}; i["order"].append("Lava.dc.html")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
li=open("Light.dc.html").read(); top=li[:li.index('<div style="width: 1440px')].replace("<title>Light that lands on things</title>","<title>New rock cools from the outside in</title>"); tail=li[li.index("</x-dc>"):].replace('"height":1360',f'"height":{H}'); assert f'"height":{H}' in tail and "New rock cools" in top
pic=lambda cap,b,alt,w,h,after="":f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">{after}
      </div>'''
say=lambda t:f'\n        <p style="{TXT}">{t}</p>'
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 23 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">New rock cools from the outside in</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">Where water turns lava to stone, the stone now glows before it goes dark. You picked this one, “outside in”, from three moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">Lava poured into a pond</div>
    <div style="display: flex; gap: 20px">
{pic("Before","2d9f06cafe0a8187461c5eeca679acc4","Lava has poured into a pond between a wall and a boulder. The new rock sinking through the water is already dull grey-brown.",600,304)}
{pic("After","0c1a0b81ca2e65d93e94a3d021849584","The same pond. The sinking rock is bright orange at its heart and darker at its edges, with small orange glints in the water.",600,304)}
    </div>
    <p style="{TXT}">The rock used to turn grey the moment it formed. Now it sinks while still hot, and lights the water and steam around it.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How it cools</div>
    <div style="display: flex; justify-content: space-between">
{pic("Just made","cc183cd9fc7bc085737a46dd0189dcb6","Close up, rock at the surface of the pond glows bright orange.",360,250,say("All of it is orange. The edges go dark in a second or two."))}
{pic("Sinking","3cb7c8cfb8e6c2757fdd8c505644c4c0","The sinking rock has dark edges and an orange middle.",360,250,say("The middle stays hot for about four seconds."))}
{pic("Settled","5f7d8f55a065bf951b7f9afe56dacf37","A dark heap on the pond floor with a few thin upright orange splits.",360,250,say("Thin splits go dark last, after up to nine seconds."))}
    </div>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">Where it shows</div>
    <p style="{TXT}">Best when lava falls into water, and a meteor landing in a pond leaves hot rock too. Water poured on top of lava barely changes, because the rock there is one cell thick. Nothing about how the game plays changed.</p>
  </div>
</div>
'''
open("Lava.dc.html","w").write(top+body+tail)
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"Where it meets water, the new crust splits and glows for a moment before it dulls.","A deep pool swells a slow bubble now and then, and it pops with a flash of heat.")
r=sub(r,"28 Oct: heaps and creeps. 30 Oct: heat breaks through a dark skin. 22 Dec: lights what is near it.","30 Oct: dark skin over heat. 22 Dec: lights what is near it. 23 Dec: new rock glows as it cools.")
r=sub(r,"21 Dec: a burning tail. 22 Dec: a dab comes down as a shower and lights the ground below it.","21 Dec: a burning tail. 22 Dec: a dab comes down as a shower and lights the ground below it. 23 Dec: leaves hot rock in water.")
open("Roster.dc.html","w").write(r)
