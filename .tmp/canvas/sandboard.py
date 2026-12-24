# Adds the "a meteor landing on sand" board under the seeds board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: sand.py.
import json
i=json.load(open("canvas.json")); assert "Sand.dc.html" not in i["boards"]; H=1660; T="A meteor splashes sand and leaves a dent"
i["boards"]["Sand.dc.html"]={"x":4560,"y":15100,"w":1440,"h":H,"title":T}; i["order"].append("Sand.dc.html")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Seeds.dc.html").read(); O="A landing flings seeds from dry flowers"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1980')==1; tail=tail.replace('"height":1980',f'"height":{H}')
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 24 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A meteor used to land on sand without moving any of it. You asked for a mix of the low ring and the tall splash, and picked “up, then out” from two moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A small meteor lands</div>
    <div style="display: flex; gap: 20px">
{pic("Before","2c3ed3a22c462df18aa1418089431f0f","Flat sand under a night sky. Two low puffs of dust roll away from where a meteor landed.",600,270)}
{pic("After","ae0a588746f4127a01e69b7ab0da23a2","The same moment. Grains of sand fly up on both sides above a small dent.",600,270)}
    </div>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How the sand goes</div>
    <div style="display: flex; justify-content: space-between">
{pic("A quarter of a second after landing","0c0fe2a8630130e4d626cbe3b19df33c","Sand bursts up out of the ground where the rock hit.",400,200)}
{pic("One second after","d483c28f427536ed693fcbf212414b0a","The grains are high on both sides and starting to come down.",400,200)}
{pic("A second and a half after","93cf1d9487c26bfd99ec1eab219c109f","The grains have come down and are hopping outward, low over the ground.",400,200)}
    </div>
    <p style="{TXT}">Up in a tall splash, down, then one low hop outward. The grains pile into a raised rim, with a few scattered farther out.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">After a whole shower</div>
    <div style="display: flex; gap: 20px">
{pic("Before","31159fd112b26b8046b0e3ea1693d8cc","Flat sand with a few pebbles, some glass and stardust lying on top.",600,210)}
{pic("After","259cc2662509159ef8da246e335f7523","A wide dent with raised sand on both sides, and glass on its floor.",600,210)}
    </div>
    <p style="{TXT}">The heat turns the floor of the dent to glass. Showers will reshape sand people have built with.</p>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What stays the same</div>
    <p style="{TXT}">Frozen sand holds, and so does sand under a stone path, wood or water. Every other ground still raises the rolling dust.</p>
  </div>
</div>
'''
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing on sand throws up a low ring of it and leaves a shallow dent.","A landing on ice chips it and sends the splinters skating away.")
r=sub(r,"24 Dec: flings seeds out of dry flowers.'","24 Dec: flings seeds out of dry flowers, and splashes sand up and leaves a dent.'")
r=sub(r,"'31 Oct: a sunny and a shaded slope, with quartz glints.'","'31 Oct: a sunny and a shaded slope, with quartz glints. 24 Dec: a meteor splashes it.'")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n"); open("Sand.dc.html","w").write(top+body+tail); open("Roster.dc.html","w").write(r)
