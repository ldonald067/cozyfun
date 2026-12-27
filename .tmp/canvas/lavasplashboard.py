# Adds the "a meteor landing in lava" board under the pond board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: lavasplash.py.
import json
i=json.load(open("canvas.json")); assert "LavaSplash.dc.html" not in i["boards"]; H=1750; T="A meteor throws glowing blobs out of lava"
i["boards"]["LavaSplash.dc.html"]={"x":4560,"y":20490,"w":1440,"h":H,"title":T}; i["order"].append("LavaSplash.dc.html")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Pond.dc.html").read(); O="A meteor throws a pond up in a crown and a jet"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1750')==1; tail=tail.replace('"height":1750',f'"height":{H}')
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 27 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A meteor used to vanish into lava. You asked for a mix of flying blobs and a thick crown, and picked “crown throws” from two moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A shower lands</div>
    <div style="display: flex; gap: 20px">
{pic("Before","ace76806a35d6964a71a087266d3ae84","A flat pool of lava between moss and wood. Only a little violet dust hangs where the rocks went in.",600,312)}
{pic("After","4fdf2eaec46c11a3e7e84cc1afa7a50b","The same moment. Orange blobs trailing drips fly up on both sides, and a bright yellow one starts to climb between them.",600,312)}
    </div>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How the splash goes, for a small meteor</div>
    <div style="display: flex; justify-content: space-between">
{pic("A third of a second in","8fc3a7252555883e29e68bf4a1dfb023","Two thick lips of bright yellow lava rise around the hole the rock made.",400,250)}
{pic("A second in","feb38ecb17d7c38d9e5e4c273063cba8","The crown has let go of four glowing blobs, each with a string of drips behind it.",400,250)}
{pic("Two and a half seconds in","9298f9a190fb5ebde521c69309d9df82","The crown has sunk, and one big blob stands in the middle on a thin, breaking neck.",400,250)}
    </div>
    <p style="{TXT}">The crown heaves up first and throws the blobs, which cool from yellow to dull red as they fly. As it sinks, one big blob climbs out of the middle on a neck that thins and snaps.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">Seventeen seconds after the shower</div>
    <div style="display: flex; gap: 20px">
{pic("Before","799eeb544e9075a21d497e5ab3f8199b","The pool of lava, flat, with moss on one side and wood on the other.",600,192)}
{pic("After","e453b36b118192ba311b93eabdf40848","The same pool, settled again, with a little dark rock on both banks. The moss and wood are unharmed.",600,192)}
    </div>
    <p style="{TXT}">Blobs that land in the pool sit there as dark lumps, then melt back in. The ones that clear the edge land as rock, so a small pool loses a little lava each time. The moss and wood beside it don’t catch fire.</p>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What stays the same</div>
    <p style="{TXT}">A narrow crack, or lava less than five squares deep, still takes a meteor quietly. The blobs never go through a roof or a wall, and they set nothing alight as they fly.</p>
  </div>
</div>
'''
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing in lava throws up glowing blobs that cool and drop back as stone.","A landing in an oil slick throws up burning drops that light it in patches as they fall back.")
r=sub(r,"and throws a pond up in a crown and then a jet.'","and throws a pond up in a crown and then a jet. 27 Dec: throws glowing blobs out of lava.'")
r=sub(r,"23 Dec: new rock glows as it cools.'","23 Dec: new rock glows as it cools. 27 Dec: a meteor throws blobs out of it.'")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n"); open("LavaSplash.dc.html","w").write(top+body+tail); open("Roster.dc.html","w").write(r)
