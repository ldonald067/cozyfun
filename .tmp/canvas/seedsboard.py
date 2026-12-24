# Adds the "seeds flung out of dry seed heads" board under the gust board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: seeds.py.
import json
i=json.load(open("canvas.json")); assert "Seeds.dc.html" not in i["boards"]; H=1980; T="A landing flings seeds from dry flowers"
i["boards"]["Seeds.dc.html"]={"x":4560,"y":13000,"w":1440,"h":H,"title":T}; i["order"].append("Seeds.dc.html")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Gust.dc.html").read(); O="A landing shakes petals and pollen loose"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1860')==1; tail=tail.replace('"height":1860',f'"height":{H}')
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 24 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A finished flower used to be one brown dot on a stalk, and a meteor beside it changed nothing. You picked “flung away” from three moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">Fuller seed heads</div>
{pic("Before","14a99932d4d861057b6d97cd2e5892c7","Eight finished flowers in a row. Each is a green stalk with a single brown dot on top.",1240,150)}
{pic("After","e64dc5e9981a6673e2d55166f6417a02","The same eight flowers, each now holding a brown seed head in its own shape.",1240,150)}
    <p style="{TXT}">Left to right: cornflower, poppy, daisy, sunflower, tulip, lavender, bluebell, cosmos. The middle petals dry on the stalk, and the outer ones fall as before.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A meteor lands between two dry flowers</div>
    <div style="display: flex; gap: 20px">
{pic("Before","689775a9cf432ed15ee3070bd4052b7f","A small meteor bursts between two finished flowers, which do not react.",600,270)}
{pic("After","2d667d0fc78deeae23c6d30422029871","The same moment. Brown seeds and husk fly up and outward from both flowers.",600,270)}
    </div>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How the seeds go</div>
    <div style="display: flex; justify-content: space-between">
{pic("As the rock lands","1ed1abd0c07aa11a21bfa00e92eeb62c","A burning rock reaches the ground between two seed heads. The right one is bursting open.",400,320)}
{pic("A fifth of a second later","d4c97d6c1e639ed976ee452a0f0bef5a","Seeds and husk have left both heads and are climbing away from the rock.",400,320)}
{pic("Half a second after landing","af089130041af4f6d375ceace79e4aa3","The seeds are high on both sides and spreading apart. Both stalks are bare.",400,320)}
    </div>
    <p style="{TXT}">Each head empties from the outside in. The seeds fly up, over and down, and grow if they land on damp soil.</p>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What stays the same</div>
    <p style="{TXT}">Watering a finished flower still brings it back, and light rain mostly leaves it alone. Gardens bloom as much as before, and a landing burns no more of them. A frozen head keeps its seeds, and so does one behind a wall two squares thick.</p>
  </div>
</div>
'''
open("Seeds.dc.html","w").write(top+body+tail)
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing shakes seeds out of the dry seed heads beside it.","A landing on sand throws up a low ring of it and leaves a shallow dent.")
r=sub(r,"and shakes petals and pollen off the flowers nearby.'","and shakes petals and pollen off the flowers nearby. 24 Dec: flings seeds out of dry flowers.'")
r=sub(r,"'Everything on the flower boards.'","'Everything on the flower boards. 24 Dec: dries into a fuller seed head.'")
open("Roster.dc.html","w").write(r)
