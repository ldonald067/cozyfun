# Adds the "a meteor landing on ice" board under the sand board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: ice.py.
import json
i=json.load(open("canvas.json")); assert "Ice.dc.html" not in i["boards"]; H=1620; T="A meteor cracks ice and splinters skate away"
i["boards"]["Ice.dc.html"]={"x":4560,"y":16880,"w":1440,"h":H,"title":T}; i["order"].append("Ice.dc.html")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Sand.dc.html").read(); O="A meteor splashes sand and leaves a dent"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1660')==1; tail=tail.replace('"height":1660',f'"height":{H}')
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 26 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">A meteor used to melt a little ice and raise grey dust. You asked for a mix of skating chips and a star of cracks, and picked “cracks first” from two moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A small meteor lands</div>
    <div style="display: flex; gap: 20px">
{pic("Before","e5e6081c1df24e74c51ec658322f9e18","A sheet of ice under a night sky. Two low puffs of grey dust stand where a meteor landed.",600,252)}
{pic("After","65485c4ff1f1e02aaee0e7d7b264248d","The same moment. White cracks spread through the ice, and splinters slide along its top.",600,252)}
    </div>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How the ice goes</div>
    <div style="display: flex; justify-content: space-between">
{pic("As it lands","66206e130c074cf49cbe2eca3092387b","The rock hits, and short cracks start out from under it.",400,170)}
{pic("A third of a second later","4628088de7ef2de7cfcc155c040880ec","The cracks reach far to both sides, and the first pieces come loose near the rock.",400,170)}
{pic("Two thirds of a second later","9831cc9034adfb40eeadd47074617844","Splinters are sliding away along the top of the ice on both sides.",400,170)}
    </div>
    <p style="{TXT}">The cracks race out first. Pieces break off along them and skate away, slower and slower, until they stop and are ice again.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A few seconds after a whole shower</div>
    <div style="display: flex; gap: 20px">
{pic("Before","573cfeb4ec98c39fcba030051d6ac330","Nearly flat ice with a shallow melted patch, a few pebbles and some stardust.",600,210)}
{pic("After","663b91741ddc2678a436876e5faf21e3","Ice full of white cracks, with a chipped top and small pieces lying along it.",600,210)}
    </div>
    <p style="{TXT}">The cracks close in about eight seconds. The dent and the scattered pieces stay, so showers will roughen a smooth rink.</p>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What stays the same</div>
    <p style="{TXT}">Whatever stands on the ice protects the ice under it. Splinters that leave the ice scrape to a stop and melt, and they never freeze your garden.</p>
  </div>
</div>
'''
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"A landing on ice chips it and sends the splinters skating away.","A landing in a pond throws up a crown of water and sends a ring out across it.")
r=sub(r,"and splashes sand up and leaves a dent.'","and splashes sand up and leaves a dent. 26 Dec: cracks ice and sends splinters skating.'")
r=sub(r,"31 Oct: a pale rim, deep blue and long fractures.'","31 Oct: a pale rim, deep blue and long fractures. 26 Dec: a meteor cracks it.'")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n"); open("Ice.dc.html","w").write(top+body+tail); open("Roster.dc.html","w").write(r)
