# Adds the "a meteor landing in a pond" board under the ice board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: pond.py.
import json
i=json.load(open("canvas.json")); assert "Pond.dc.html" not in i["boards"]; H=1750; T="A meteor throws a pond up in a crown and a jet"
i["boards"]["Pond.dc.html"]={"x":4560,"y":18620,"w":1440,"h":H,"title":T}; i["order"].append("Pond.dc.html")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Ice.dc.html").read(); O="A meteor cracks ice and splinters skate away"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1620')==1; tail=tail.replace('"height":1620',f'"height":{H}')
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 26 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A meteor used to sink into a pond with a wisp of steam. You asked for a mix of a crown and a tall jet, and picked “crown, then jet” from two moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A shower lands</div>
    <div style="display: flex; gap: 20px">
{pic("Before","8ea6d8ac55e999c540596c0b320d9b1b","A flat pond under a night sky. A small cloud of steam and violet dust hangs where the rocks went in.",600,312)}
{pic("After","9b01e1ae8d34005a3cde287a18cada46","The same moment. Two tall sheets of water lean out to each side and break into drops, with fire and dust between them.",600,312)}
    </div>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How the splash goes, for a small meteor</div>
    <div style="display: flex; justify-content: space-between">
{pic("A third of a second in","c25efe49ce0a2ff67dea50f3309f4d51","A crown of pale water stands up around a dark hole in the pond.",400,250)}
{pic("Three quarters of a second in","d7929e670d5c5cbecb71ccb9d52a2c67","The crown has opened wide and broken into drops, and a low ripple runs out to both sides.",400,250)}
{pic("A second and a half in","7816c9757c608b6fbd09fc4c917d985e","The crown has fallen, and a tall thin jet of water stands in the middle.",400,250)}
    </div>
    <p style="{TXT}">The crown goes up first, leans out and breaks into drops. As it falls, a jet shoots up from the middle, and a low ripple runs out to the banks.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">Fifteen seconds after the shower</div>
    <div style="display: flex; gap: 20px">
{pic("Before","6fd278a75afa2dbb3fe6217012479136","A flat pond with violet ink spreading down through it.",600,192)}
{pic("After","ba4131a9ef01f897a90fd618f532e400","The same pond, flat again, with a little more violet in it.",600,192)}
    </div>
    <p style="{TXT}">The pond lies flat again. Over the next two minutes a shower costs a garden pond about 28 squares of water. It used to cost about 104.</p>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What stays the same</div>
    <p style="{TXT}">A trickle, a very shallow puddle or a narrow cup still takes a meteor quietly. The water never goes through a roof or a wall, and a violet pond throws violet water.</p>
  </div>
</div>
'''
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing in a pond throws up a crown of water and sends a ring out across it.","A landing in lava throws up glowing blobs that cool and drop back as stone.")
r=sub(r,"26 Dec: cracks ice and sends splinters skating.'","26 Dec: cracks ice and sends splinters skating, and throws a pond up in a crown and then a jet.'")
r=sub(r,"30 Oct: depth, currents and falling streaks.'","30 Oct: depth, currents and falling streaks. 26 Dec: a meteor throws up a crown and a jet.'")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n"); open("Pond.dc.html","w").write(top+body+tail); open("Roster.dc.html","w").write(r)
