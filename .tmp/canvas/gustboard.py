# Adds the "petals and pollen shaken loose" board under the ink board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: gust.py.
import json
i=json.load(open("canvas.json")); assert "Gust.dc.html" not in i["boards"]; H=1860; T="A landing shakes petals and pollen loose"
i["boards"]["Gust.dc.html"]={"x":4560,"y":11020,"w":1440,"h":H,"title":T}; i["order"].append("Gust.dc.html")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Ink.dc.html").read(); O="Stardust’s violet sinks like ink"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count(f'"height":{H}')==1
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 23 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A meteor used to burn what it touched while the rest of the garden stood still. You liked two of three moving versions, so this is the mixture you picked: “the cloud lifts, then blows away”. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A meteor shower</div>
    <div style="display: flex; gap: 20px">
{pic("Before","73a37bdf2fdd8f277ec1fabb5f11a433","A meteor shower lands between two sunflowers, which do not react.",600,272)}
{pic("After","05bc7b0354b2f8fef377069f8400c786","The same moment. Golden pollen and petals stream away from both sunflowers.",600,272)}
    </div>
    <p style="{TXT}">Petals fly off at once, away from the rock. The pollen follows about a second later. Each flower sheds its own colours.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How the pollen goes</div>
    <div style="display: flex; justify-content: space-between">
{pic("As the rocks land","190532a4ca8134c73aa01413f8e5a2d0","Orange specks burst off the rim of a sunflower on every side.",400,320)}
{pic("Half a second later","fb4deffce73fd8c7b2b92daad874c516","The specks have risen into a loose cloud above the flower, and petals are already flying left.",400,320)}
{pic("Nearly a second after that","8ab98823d03ed525f09ff0283e0d0fc1","The cloud is streaming away to the left, and the sunflower is still whole.",400,320)}
    </div>
    <p style="{TXT}">It lifts off the flower, hangs for a moment, and then the wind from the landing takes it.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A small landing on a path</div>
    <div style="display: flex; gap: 20px">
{pic("Before","5cdf57836e277bfdd181956f19833087","A few rocks land on a stone path between two flower beds. The flowers do not react.",600,272)}
{pic("After","ce29e7723ad51f13873c6bdc47b80788","The same moment. Cream pollen drifts off the lavender and lilac pollen off the poppy, away from the path.",600,272)}
    </div>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What stays the same</div>
    <p style="{TXT}">The loose petals are extra, so every flower keeps its shape, and gardens come through a shower about as well as before. A wall two squares thick shelters the flowers behind it, and a frozen flower keeps its petals. Rocks fall on through the pollen instead of bursting on it.</p>
  </div>
</div>
'''
open("Gust.dc.html","w").write(top+body+tail)
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing shakes loose petals and pollen from the flowers beside it.","A landing shakes seeds out of the dry seed heads beside it.")
r=sub(r,"23 Dec: leaves hot rock in water, and rolls dust out where it lands.","23 Dec: leaves hot rock in water, rolls dust out where it lands, and shakes petals and pollen off the flowers nearby.")
open("Roster.dc.html","w").write(r)
