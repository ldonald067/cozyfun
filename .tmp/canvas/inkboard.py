# Adds the "ink in the pond" board under the dust board and brings the roster up to date. Run in a folder holding the canvas's project files. Pictures: ink.py.
import json
i=json.load(open("canvas.json")); assert "Ink.dc.html" not in i["boards"]; H=1860; T="Stardust’s violet sinks like ink"
i["boards"]["Ink.dc.html"]={"x":4560,"y":9040,"w":1440,"h":H,"title":T}; i["order"].append("Ink.dc.html")
open("canvas.json","w").write(json.dumps(i,indent=2,ensure_ascii=False)+"\n")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
la=open("Dust.dc.html").read(); O="A meteor rolls dust out where it lands"
top=la[:la.index('<div style="width: 1440px')]; assert top.count(f"<title>{O}</title>")==1; top=top.replace(O,T)
tail=la[la.index("</x-dc>"):]; assert tail.count('"height":1720')==1; tail=tail.replace('"height":1720',f'"height":{H}')
pic=lambda cap,b,alt,w,h:f'''      <div style="width: {w}px; display: flex; flex-direction: column; gap: 8px">
        <div style="{CAP}">{cap}</div>
        <img src="/_blob/{b}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">
      </div>'''
body=f'''<div style="width: 1440px; height: {H}px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 23 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{T}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">Dust on a pond used to tint only the top row or two. You picked this one, “ink sinking”, from three moving versions, then asked for more violet. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A dab of stardust</div>
    <div style="display: flex; gap: 20px">
{pic("Before","b606a9f5ccef0631418c2e18b30fcb0c","A pond with a thin pale line of violet along its surface where dust landed.",600,272)}
{pic("After","462ad15d70135679473b8cf0b7b77d8c","The same moment. Violet threads hang down through the pond, some almost to the bottom.",600,272)}
    </div>
    <p style="{TXT}">A typical dab turns about 380 of this pond’s 3,300 squares, most of it within ten seconds.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">How it sinks</div>
    <div style="display: flex; justify-content: space-between">
{pic("Just after the dust lands","a2d481abf3d0dc5afe43a279fce19b24","Four short violet threads start down from the surface.",400,320)}
{pic("A second and a half later","6e0df9641a7e3c7514774cb9b7027f47","The threads are longer and have begun to curl.",400,320)}
{pic("Two seconds after that","d991063829a0a236d0ef1873ceb67169","The threads have curled, thickened and ended at different depths.",400,320)}
    </div>
    <p style="{TXT}">Each thread starts with its own amount of ink, so they end at different depths and leave a ragged edge.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">After a meteor shower</div>
    <div style="display: flex; gap: 20px">
{pic("Before","ac3878772c0fd541c61cecf582340eff","A thin violet line on the pond after a meteor shower.",600,272)}
{pic("After","271c91dd6afe1725305ba84abc35b3e4","The same moment. Violet pools under the surface and sinks in two threads.",600,272)}
    </div>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">Where it stops</div>
    <p style="{TXT}">Each grain only has so much ink, so the violet runs out by itself. Moonwater you paint stays where you put it, and so do ponds in saved games. Violet does not turn blue again. Gardens in and beside a pond grow as before, and a boulder on the bottom can pick up a few starry marks.</p>
  </div>
</div>
'''
open("Ink.dc.html","w").write(top+body+tail)
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
r=open("Roster.dc.html").read()
r=sub(r,"Charging a pond sends its violet spreading out from where the dust landed.","Steam that rises through drifting dust carries a little of its glitter up with it.")
r=sub(r,"22 Dec: gives a little light of its own.","22 Dec: gives a little light of its own. 23 Dec: its violet sinks through a pond like ink.")
open("Roster.dc.html","w").write(r)
