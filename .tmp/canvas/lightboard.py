import json,hashlib
B=[("Main",0,0,1440,1340,"The garden, flower by flower"),("Reshape",1520,0,880,800,"Two species that needed a new shape"),("Life",0,1460,1440,800,"A life you can read from across the room"),("States",1520,1460,1440,940,"Flowers that answer the world"),("Shortlist",0,2780,1440,1140,"The eight things, and what became of them"),("Roster",1520,2780,1440,2880,"Every interaction, and where it stands"),("Depth",3040,0,1440,2010,"Flowers with more depth: the October choice"),("Elements",3040,2780,1440,1900,"The elements since October"),("Next",4560,2780,1440,1260,"Stardust, meteor, rocket and spark")]
N=lambda x,y,t,w:{"x":x,"y":y,"text":t,"kind":"title1","maxW":w}
def index(b): return {"v":3,"createdOnFiles":{"v":1,"at":"2026-10-18T20:40:00Z"},"title":"Flowers and Interactions","launch":{"view":"canvas"},"pages":[],"boards":{n+".dc.html":{"x":x,"y":y,"w":w,"h":h,"title":t} for n,x,y,w,h,t in b},"order":[r[0]+".dc.html" for r in b],"notes":{"flowers":N(0,-300,"Flowers",2400),"interactions":N(0,2480,"Every interaction",2960),"elements":N(3040,2480,"The elements",2960)},"designSystems":[]}
old=json.dumps(index(B),indent=2,ensure_ascii=False)
assert any(hashlib.sha256(s.encode()).hexdigest().startswith("15ce51fba8f6") for s in (old,old+"\n")), "index differs from the live one"
open("canvas.json","w").write(json.dumps(index(B+[("Light",4560,4160,1440,1360,"Light that lands on things")]),indent=2,ensure_ascii=False)+"\n")
CARD="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px 19px; display: flex; flex-direction: column; gap: 14px"
HEAD="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
TXT="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"
CAP="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2"
img=lambda i,alt,w,h:f'<img src="/_blob/{i}" alt="{alt}" style="width: {w}px; height: {h}px; image-rendering: pixelated; border-radius: 6px">'
nx=open("Next.dc.html").read(); top=nx[:nx.index('<div style="width: 1440px')].replace("<title>Stardust, meteor, rocket and spark</title>","<title>Light that lands on things</title>"); tail=nx[nx.index("</x-dc>"):].replace('"height":1260','"height":1360'); assert '"height":1360' in tail and "Light that lands" in top
half=lambda label,i,alt:f'''        <div style="display: flex; flex-direction: column; gap: 8px">
          <div style="{CAP}">{label}</div>
          {img(i,alt,600,272)}
        </div>'''
body=f'''<div style="width: 1440px; height: 1360px; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">BUILT 22 DECEMBER · BEFORE, THEN AFTER</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">Light that lands on things</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">What burns now lights what is around it. The light fades with distance, and walls cast shadows. You picked this one, “real light”, from three moving versions. Every picture was played by the game.</p>
  </div>
  <div style="{CARD}">
    <div style="{HEAD}">A campfire lights the yard</div>
    <div style="display: flex; gap: 20px">
{half("Before","6580e349030ed445d3d9cf55fcb53149","A night yard with a campfire, a pond, a tall wall and a garden. The fire glows, but the stone beside it stays plain grey.")}
{half("After","8ebe479e0fb14fb4865ef159ce93ac88","The same yard. The floor, boulder and pond wall facing the fire are warm orange, and the garden behind the tall wall stays dark.")}
    </div>
    <p style="{TXT}">Stone facing the fire turns warm. The glow is strongest beside the flames and gone about 60 cells away, and the garden behind the tall wall stays in shadow. One spark barely shows; a whole fire lights the yard.</p>
  </div>
  <div style="display: grid; grid-template-columns: 638px 638px; gap: 20px">
    <div style="{CARD}">
      <div style="{HEAD}">Fire glints on water</div>
      {img("81ac11305476c8afe99297e4d055d0d8","A meteor falling toward a pond, before and after. After, small warm glints lie near the top of the water and the pond walls are lit.",598,248)}
      <p style="{TXT}">Small, clear glints near the surface, and the water stays blue. Spread evenly, faint orange over blue looked muddy.</p>
    </div>
    <div style="{CARD}">
      <div style="{HEAD}">Lava lights its cave</div>
      {img("cfc896bbf126d0278b84956332927fc4","Lava pouring between two stone posts, before and after. After, the posts facing it glow orange while the ice beside them stays blue.",598,248)}
      <p style="{TXT}">Plants, wood, ice, smoke and steam take only part of the light. At full strength the ice went beige, and a log looked like the hot coal beside it.</p>
    </div>
  </div>
  <div style="{CARD.replace('gap: 14px','gap: 8px')}">
    <div style="font-family: 'Newsreader', serif; font-size: 22px; font-weight: 600; color: #f4dfb8">What gives light</div>
    <p style="{TXT}">Fire, lava, meteors, lit rockets, sparks and hot coals give the most. Glass gives some while it cools. Stardust and an attuned wellspring give a little, and moonwater less still. Nothing about how the game plays changed.</p>
  </div>
</div>
'''
open("Light.dc.html","w").write(top+body+tail)
def sub(s,a,b): assert s.count(a)==1,a; return s.replace(a,b)
nx=sub(nx,"Next: light that fades with distance</div>","Then: light that lands on things</div>")
nx=sub(nx,"One idea shared by everything that glows, so a fire lights the water and stone beside it. Not started.","One idea shared by everything that glows, so a fire lights the water and stone beside it. Built 22 December: it has the board below.")
open("Next.dc.html","w").write(nx)
r=open("Roster.dc.html").read()
r=sub(r,"Its light falls on nearby stone and water, fading with distance.","Where it meets water, the new crust splits and glows for a moment before it dulls.")
r=sub(r,"28 Oct: heaps and creeps. 30 Oct: dark skin with heat breaking through.","28 Oct: heaps and creeps. 30 Oct: heat breaks through a dark skin. 22 Dec: lights what is near it.")
r=sub(r,"30 Oct: one heat scale, from white core to red tip.","30 Oct: one heat scale, from white core to red tip. 22 Dec: lights what is near it.")
r=sub(r,"A drift lights the water it settles over, once light fades with distance.","Charging a pond sends its violet spreading out from where the dust landed.")
r=sub(r,"21 Dec: calm amethyst with pinpoints of starlight. Each grain keeps its shade as it falls.","21 Dec: calm amethyst with pinpoints of starlight. 22 Dec: gives a little light of its own.")
r=sub(r,"Its fire lights the ground it is about to hit, once light fades with distance.","A landing throws up a brief puff of dust from whatever it hits.")
r=sub(r,"22 Dec: a dab comes down as a shower, 18 of its 28 rocks landing instead of 3.","22 Dec: a dab comes down as a shower and lights the ground below it.")
open("Roster.dc.html","w").write(r)
