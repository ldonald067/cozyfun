# Scratch (2026-12-21): the canvas edits. Reads the boards as fetched, writes them into the scratchpad copy.
import json, re
SP='SCRATCHPAD/'  # where the boards were fetched to and written
SRC=SP+'artifact-files/427c4976-6217-457e-b0d4-26c0f885aa97/project/'
OUT=SP+'canvas/project/'
B=lambda i:'/_blob/'+i
IMG=dict(o0='c43be398e276680c04f1b925d4c6b8c9',o1='c5faacc43efe8b654094e179c00e222f',o2='2542098866e9d5dc94354ff5e25a3382',o3='04b0b00ac284888ac225ae56ec7fdae9',o4='8382eee380711effb19b12bc0720ab8e',o5='6095ca98d94cbeb8c9f893a6d6074ee9',o6='ccf10b0a35d27faae0b0504a13ed3a98',o7='19cca0f01744ba34b59b6dbc53127166',
bud='75ef2e4f4644dd3abde1166c1d65eae4',opening='228c3584c4c107bbe66d0883d95bf950',open='af8b35ade8b3392b9fc5eddb96d95514',dull='f543c69a13fd5f402397f719cd116a26',fading='35731f41838fcd41bc85d04d812a371c',seed='bc279ecb2c3dc8277c3633f8164a8745',
wet='187cdd371d306c592a569b8cbbb30f0b',frozen='fa03210c63adaede1f8399cc607313e4',scorched='44a267cb5f21895e630dd6e7a444dd0a',moonlit='fe81e2a54a66b94a28c72c8e4ffc9cb1',
waterB='225dad85bc8bfc1db1e6e589c36f04e5',waterN='be92d8ea18dca2d01b0fcd772e648fe4',heatB='bbcb96240905688b920c72fff8d00200',heatN='c1b0efc96bd1e74d54c408c46bbfb23c',liqB='20f047e303782f9f01c2aca89c8a21b6',liqN='acf5d82da3868c4cde88a936dd5dc128',solB='b15cf1f50858ee2f1ad18aa39eaf9589',solN='074828010a8e270db92d2fb79ff55e85',livB='2f65fe909a762a5a671f03425f9c5a3c',livN='73c6c33a9e3a5584cd8a3310058a1035',meaB='304562600c89c0761f0b81829bc1fe65',meaN='bb845c866467f2bbc0e8c35990bfc49d',six='1da8f25edb7ad5cd77a06ea2ec580957',dust='db6a3dc92a84513b57da4b70022cc434',meteor='9eeaac583d8a66bda25b2ee67bf50496')
b=lambda k:B(IMG[k])
def load(n): return open(SRC+n+'.dc.html').read()
def save(n,s): open(OUT+n+'.dc.html','w').write(s)
def sub(s,pairs):
    for a,c in pairs:
        assert s.count(a)==1 or (s.count(a)==2 and '<title>'+a+'</title>' in s),(s.count(a),a[:90]); s=s.replace(a,c)
    return s
def between(s,a,z,new):
    i=s.index(a); j=s.index(z,i); return s[:i]+new+s[j:]

# --- Main: 18 October beside the game now
s=load('Main')
s=sub(s,[('height: 1080px','height: 1340px'),('"height":1080','"height":1340'),
('FLOWERS · RENDERER ONLY · NO SIM CHANGE','FLOWERS · LIVE · EACH GROWN FROM ONE PAINTED SEED'),
('Left of each pair is today, read cell by cell off the game\'s own showcase capture. Right is the proposal. Same cells, same sizes: the simulation is untouched, only the colour each cell is painted changes, so there is no parity risk.','Left of each pair is the game on 18 October. Right is the game now: one seed painted on soil, watered, and grown by the game’s own engine. Heads grew from 7 cells across to as many as 13 on 29 October, and took their sculpted light on 17 December.'),
('1 cell = 4 px, about the size in play','1 cell = 3 px, about the size in play'),
('"default":8,"min":6,"max":12','"default":6,"min":4,"max":6'),('this.props.zoom ?? 8','this.props.zoom ?? 6'),
('bigH: 14 * zoom }','bigH: 14 * zoom, nowW: 17 * zoom, nowH: 30 * zoom }'),
('alt="{{item.name}} today, as drawn in the game"','alt="{{item.name}} on 18 October"'),('>Today</div>','>18 Oct</div>'),
('alt="{{item.name}} proposed" style="width: {{bigW}}px; height: {{bigH}}px;','alt="{{item.name}} now" style="width: {{nowW}}px; height: {{nowH}}px;'),('>Proposed</div>','>Live now</div>'),
('''              <img src="{{item.today}}" alt="" style="width: 36px; height: 56px; image-rendering: pixelated">
              <img src="{{item.proposed}}" alt="" style="width: 36px; height: 56px; image-rendering: pixelated">''','''              <img src="{{item.proposed}}" alt="" style="width: 51px; height: 90px; image-rendering: pixelated">'''),
('Stalks too.</span> A darker node every third cell and a pale tip on each leaf, so a stalk reads as something growing rather than a green line.','Stalks too.</span> A leaf every third cell, the lower ones two cells long, so a stalk reads as something growing rather than a green line.'),
('How it would be checked.</span> renderer:probe already gates flower identity; each species\' heart and tips would get a distance floor there, so a later change cannot flatten them again.','How it is checked.</span> renderer:probe measures every pair of species. The closest two sit 68 apart against a floor of 60, so a later change cannot flatten them into each other.')])
notes=['A frilled blue dome on a green cup, lit from the top left.','A wide bowl of petals round the black blotch and grey-green seed capsule: the mark everyone knows a poppy by.','White rays round a gold eye, falling into shade on the far side.','A broad speckled seed disc in a ring of gold petals: the biggest head in the garden.','A true cup with a notched lip, deepening toward the base.','A narrow spike of buds, light and dark by turns, palest at the top.','Bells hang from a green stem that climbs and bends over.','Notched magenta petals round a gold heart.']
for v,n in enumerate(notes):
    s=re.sub(r"(\{ v: %d, name: '[^']+', today: '[^']+', proposed: ')[^']+(',\s*change: ')[^']*'"%v,lambda m:m.group(1)+b('o%d'%v)+m.group(2)+n+"'",s)
save('Main',s)

# --- Reshape: three steps
s=load('Reshape')
s=sub(s,[('height: 620px','height: 800px'),('"height":620','"height":800'),('SIM CHANGE · THE BLOOM SHAPE TABLE','SHIPPED 22 OCTOBER · GREW AGAIN 29 OCTOBER'),('Two species need a new shape','Two species that needed a new shape'),
('Colour cannot rescue these: today a tulip is a seven-wide crown and a bluebell is a bare arch. A tulip is a cup, and a bluebell nods its bells off one side of a curved stem.','Colour could not rescue these: a tulip was a seven-wide crown and a bluebell a bare arch. Both got their own shape, then grew with every other head.'),
('gap: 18px; align-items: flex-end','gap: 14px; align-items: flex-end'),
('alt="{{item.name}} today" style="width: 90px; height: 140px;','alt="{{item.name}} on 18 October" style="width: 63px; height: 98px;'),('>Today</div>','>18 Oct</div>'),
('alt="{{item.name}} reshaped" style="width: 90px; height: 140px; image-rendering: pixelated; border-radius: 6px; outline: 1px solid #b9a8ff; outline-offset: 2px">','alt="{{item.name}} on 22 October" style="width: 63px; height: 98px; image-rendering: pixelated; border-radius: 6px">'),
('<div style="font-size: 12px; color: #b9a8ff; font-weight: 600">Reshaped</div>\n          </div>','<div style="font-size: 12px; color: #a7b0c2">22 Oct</div>\n          </div>\n          <div style="display: flex; flex-direction: column; gap: 6px; align-items: center">\n            <img src="{{item.now}}" alt="{{item.name}} now" style="width: 119px; height: 210px; image-rendering: pixelated; border-radius: 6px; outline: 1px solid #f0b45a; outline-offset: 2px">\n            <div style="font-size: 12px; color: #f0b45a; font-weight: 600">Live now</div>\n          </div>'),
("reshaped: '/_blob/5bb5cdfcf2c3cea39adac18e2a455406',","reshaped: '/_blob/5bb5cdfcf2c3cea39adac18e2a455406', now: '%s',"%b('o4')),("reshaped: '/_blob/55152f0d5e08faeb191bba91f19a98b9',","reshaped: '/_blob/55152f0d5e08faeb191bba91f19a98b9', now: '%s',"%b('o6')),
('Five cells wide and four tall: three lit petal lips, a pale streak down the near petal, deepening to the base. Fifteen cells, the same as today.','From fifteen cells to sixty-one: a cup nine cells wide and nine tall.'),
('A green scape that climbs and bends over, with bells hanging from it, each bell’s mouth lit. Twelve cells against today’s eight.','From eight cells to forty-four: a stem that bends over with its bells hanging free.'),
('Cost: the shape table lives in three places (the Rust sim, the JS engine, the showcase), and renderer:probe already fails when they disagree. It needs a parity scenario that grows each new head, and the test that two species grow different silhouettes keeps guarding it.','The shapes live in the Rust sim and the JS engine, and the showcase now reads the engine’s own table. renderer:probe fails if the two engines ever disagree, and a test keeps every species’ silhouette different.')])
save('Reshape',s)

# --- Life: one poppy, start to finish
s=load('Life')
i=s.index("  <div style=\"display: flex; flex-direction: column; gap: 12px\">\n    <div style=\"font-size: 14px; font-weight: 600; color: #a7b0c2\">Today, from"); j=s.index("  <div style=\"display: flex; flex-direction: column; gap: 12px\">\n    <div style=\"font-size: 14px; font-weight: 600; color: #f0b45a\">Proposed, poppy")
s=s[:i]+s[j:]
s=sub(s,[('height: 700px','height: 800px'),('"height":700','"height":800'),('· RENDERER ONLY','· LIVE'),('The sim already tracks every stage. Today the picture shows only some of them: a bud is one cell of its colour, slightly greened, and every species goes to seed as the same straw-and-husk head. The proposal draws each stage the sim already knows, shown here for the poppy.','One poppy, from one painted seed and one watering, followed for four and a half minutes in the game as it is now. Every stage the sim tracks is drawn, and each species goes to seed in its own way.'),
('Proposed, poppy','The same plant throughout, with the time since the seed was painted'),
('alt="{{item.label}}" style="height: 140px; width: 90px;','alt="Poppy: {{item.label}}" style="height: 240px; width: 136px;')])
i=s.index("      today: ["); j=s.index("      stages: ["); s=s[:i]+s[j:]
st=[('Bud','bud','7 seconds. One cell of the colour to come, over a green stalk.'),('Opening','opening','12 seconds. The dome fills outward from the black heart.'),('Open','open','18 seconds. All 66 cells, and pale pollen drifting off it.'),('Dulling','dull','1 min 44. Its pollen is spent and the reds go quiet.'),('Shedding','fading','3 min 21. Petals drop one at a time and fall in the flower’s own colour.'),('Seed head','seed','4 min 28. A dry capsule, which sows new plants while you are away.')]
s=between(s,"      stages: [","    };\n","      stages: [\n"+"".join("        { label: '%s', src: '%s', note: '%s' },\n"%(l,b(k),n) for l,k,n in st)+"      ],\n")
save('Life',s)

# --- States
s=load('States')
s=sub(s,[('height: 820px','height: 940px'),('"height":820','"height":940'),('COSMIC · RENDERER ONLY','COSMIC · LIVE'),
('Today each state is one tint over the whole head: wet is a 12% green wash, so a watered poppy just looks a little greener. The proposal draws what each one is.','In October each state was one tint over the whole head. Now each is drawn as the thing it is, on the big heads, and stronger since 29 October.'),
('alt="{{item.name}} poppy today" style="width: 90px; height: 140px;','alt="{{item.name}} poppy on 18 October" style="width: 72px; height: 112px;'),('>Today</div>','>18 Oct</div>'),
('alt="{{item.name}} poppy proposed" style="width: 90px; height: 140px;','alt="{{item.name}} poppy now" style="width: 119px; height: 210px;'),('>Proposed</div>','>Live now</div>'),
('The baseline: the proposed poppy from the first board.','The same poppy as the first board, for comparison.'),
('Wet petals deepen, and a few rim tips hold a bead of dew.','Petals deepen, and rim tips hold a bead of dew.'),
('Frost grows in from the rims and glints; the heart keeps its colour, dimmed. Today the whole head goes 56% pale.','Frost closes in from the rims and glints; the heart keeps some of its colour.'),
('Char eats in from the rim with a live ember line where it meets petal. Today the head goes 62% brown.','Char eats through the head with live embers at its edges. In play a wet head holds this for under half a second before it burns.'),
('The plant’s own colours cool toward starlight, brightest at the tips, under a starlight glow. Today moonlight swaps every species for one shared lilac, so every moonlit flower looks the same.','The plant’s own colours cool toward starlight, so a moonlit poppy is still a poppy. It used to turn the same lilac as every other species.'),
('Today a wet bloom only takes the wet tint','A wet bloom still only takes the wet look')])
assert s.count('SIM CHANGE · FILMSTRIP BEFORE DECIDING')==2; s=s.replace('SIM CHANGE · FILMSTRIP BEFORE DECIDING','NOT BUILT · SIM CHANGE · FILMSTRIP BEFORE DECIDING')
for n,k in [('Open','open'),('Wet','wet'),('Frozen','frozen'),('Scorched','scorched'),('Moonlit','moonlit')]:
    s=re.sub(r"(name: '%s', today: '[^']+', proposed: ')[^']+"%n,lambda m:m.group(1)+b(k),s)
save('States',s)

# --- Depth: the record of a decision
s=load('Depth')
s=sub(s,[('height: 1900px','height: 2010px'),('"height":1900','"height":2010'),('RENDERER ONLY · MEASURED 2026-10-22','DECIDED 22 OCTOBER · C SHIPPED · KEPT AS THE RECORD'),
('<span style="color: #f4dfb8; font-weight: 600">Ours today</span>','<span style="color: #f4dfb8; font-weight: 600">Ours on 22 Oct</span>'),
("tag: 'AS IT IS LIVE', name: 'Today'","tag: 'AS IT WAS ON 22 OCTOBER', name: 'Before'"),("tag: 'C', name:","tag: 'C · SHIPPED 22 OCTOBER', name:")])
i=s.index('<p style="margin: 0; max-width: 1080px; font-size: 14px; line-height: 1.55; color: #a7b0c2">Tried and left out')
s=s[:i]+'<p style="margin: 0; max-width: 1080px; font-size: 15px; line-height: 1.55; color: #d3d9e4"><span style="color: #f4dfb8; font-weight: 600">What happened next.</span> The outline went live. A week later the heads themselves grew, from 7 cells across to as many as 13, which made room for the light that A could not show at 7: since 17 December every head is lit as a dome from the top left. The first board has them as they are now.</p>\n  '+s[i:]
save('Depth',s)

# --- Shortlist
s=load('Shortlist')
s=sub(s,[('height: 1080px','height: 1140px'),('"height":1080','"height":1140'),('Renderer changes come first: every player sees them, and they cannot move the simulation. Then your two open questions from the handoff, which are real physics and need filmstrips before anything ships.','All eight are settled: seven shipped and one was built, measured and dropped. What came after them is on the element boards, and what is next is beside those.'),
('RANKED BY WHAT A PLAYER SEES, AGAINST WHAT IT RISKS','THE OCTOBER SHORTLIST · CLOSED'),('If we do eight things','The eight things, and what became of them'),
("4: ['dropped', 'Built and measured; it moved nothing'],","4: ['dropped', 'Built and measured; it moved nothing'], 5: ['shipped', '23 Oct'], 6: ['shipped', '28 Oct'],")])
s=between(s,'<span style="color: #f4dfb8; font-weight: 600">Where it stands (22 Oct).</span>','\n  </div>\n</div>\n</x-dc>','<span style="color: #f4dfb8; font-weight: 600">Where it ended (21 Dec).</span> 1, 2 and 7 shipped together on 19 Oct, 3 on 20 Oct, 8 on 22 Oct with an outline round every flower head, 5 on 23 Oct and 6 on 28 Oct: a burnt log now glows along its cracks for about 26 seconds, up from 7. 4 was built and dropped: lava’s heat across a gap moved nothing (84 ice cells left without it, 85 with it).')
save('Shortlist',s)

# --- Roster
s=load('Roster')
s=sub(s,[('height: 2240px','height: 2880px'),('"height":2240','"height":2880'),
('Under each material, the one change that would make it read best. The layer tag is my read of where that change would live.','Under each material, what has shipped since October in green, then the one change that would make it read best now. The layer tag is my read of where that change would live.'),
('        <div style="font-size: 14px; line-height: 1.5; color: #d3d9e4">{{m.idea}}</div>','        <sc-if value="{{m.live}}" hint-placeholder-val="{{true}}">\n          <div style="font-size: 13px; line-height: 1.45; color: #7fcf9a">{{m.live}}</div>\n        </sc-if>\n        <div style="font-size: 14px; line-height: 1.5; color: #d3d9e4">{{m.idea}}</div>'),
("const M = (name, roles, layer, idea, fact) => ({\n      name, idea, fact: fact || '',","const M = (name, roles, layer, idea, fact, live) => ({\n      name, idea, fact: fact || '', live: live || '',")])
R=[('Eraser','clears','r','Erased cells puff into a brief wisp of dust instead of blinking out.','',''),
('Wall','blocks anchored resists stains hearth crumbles','r','Freeze-thaw stress shows as hairline cracks that widen before a brick crumbles.','','10 Dec: bricks keep their joints when wet, frozen or starlit.'),
('Stone','blocks slumps weathers hosts born erodes','r','A stream’s trough gets darker wet banks, so you can see where water has cut.','','31 Oct: broken faces with cracks, not speckle.'),
('Sand','pours! clumps! drains vitrifies settles','s','Pours as a fanning cone with a puff where it lands; wet sand stands in steeper, darker slopes.','pours lasts 34 ticks against a floor of 30; wet sand clumps for 46.','31 Oct: a sunny and a shaded slope, with quartz glints.'),
('Water','flows hydrates quenches boils rinses','s','A pour spreads faster. It heaps now, and takes about 15 seconds to level.','The audit’s boils scene is really a quench, still to be fixed.','20 Oct: a warmed pool melts ice. 30 Oct: depth, currents and falling streaks.'),
('Moonwater','moves marks cleans bursts! freezes','r','Marking a cell cosmic sends a ring of sparkle out through the water.','bursts holds on 31 of 32 seeds.','30 Oct: deepens to violet, like water.'),
('Smoke','rises soots','r','Soot builds as a stain darkest nearest the flame and fading above it.','','30 Oct: drawn on the one heat scale fire uses.'),
('Steam','rises condenses frosts','s','Steam off a pond gathers into one plume rather than a column of puffs.','','23 Oct: billows into soft puffs instead of a dotted thread.'),
('Soil','falls greens breathes roots feeds reborn','s','The petrichor plume after a dry spell rises taller and lingers.','','31 Oct: dark topsoil over paler earth, with pebbles.'),
('Wood','burns steams hosts feeds','r','A charred log flakes at its edges as it ashes over.','','28 Oct: a burnt log glows along its cracks for about 26 seconds. 31 Oct: grain and knots.'),
('Fire','ignites dries! softens thaws! vitrifies','s','Drying a wet patch throws visible puffs of steam before it scorches.','thaws holds on 31 of 32 seeds; the ember half of dries on 27.','30 Oct: one heat scale, from white core to red tip.'),
('Lava','flows quenched! vitrifies scorches cools','r','Its light falls on nearby stone and water, fading with distance.','quenched holds on 31 of 32 seeds. Lava touching ice still crusts over before it can melt it.','28 Oct: heaps and creeps. 30 Oct: dark skin with heat breaking through.'),
('Ice','freezes condenses! stresses pauses melts','r','Frost feathers creep across nearby glass and wet stone before they freeze.','condenses holds on 30 of 32 seeds.','20 Oct: hot water melts it. 31 Oct: a pale rim, deep blue and long fractures.'),
('Moss','spreads colonizes dew overtaken dries','r','Dew beads roll to the edge and drip, and a spore burst leaves a visible puff.','','16 Dec: lit cushions on top, dead moss beneath.'),
('Seed','roots germinates! settles rots dormant smothered','s','Seeds visibly swell before they sprout.','Growing taller when fed cosmic holds on 31 of 32 seeds.','29 Oct: a watered garden grows taller. 17 Dec: each seed looks like its own flower’s.'),
('Flower','opens! pollen wilts','s','Rain revives a fading flower (the weather board has it).','A tulip and a sunflower open whole on 30 of 32 seeds; on the misses none of that kind grew.','Everything on the flower boards.'),
('Pollen','drifts seeds fades','r','Motes catch the lamplight, and a head flashes gold as it takes a mote in.','','28 Oct: shed petals keep their colour. 17 Dec: pollen takes its flower’s tint.'),
('Stem','climbs footing! burns','s','A stalk leans toward open air, and a cut stalk topples rather than drops.','footing holds on 31 of 32 seeds.','16 Dec: a leaf every third cell, the lower ones longer.'),
('Glass','forms beads shatters','r','Condensation gathers into runs that trickle down the pane.','','31 Oct: a sheen that jogs across the pane.'),
('Ember','glows cools quenched!','s','A doused ember swirls a wider inky murk.','Its cloud check holds on 31 of 32 seeds.','23 Oct: hisses up steam when doused. 28 Oct: glows in cracks.'),
('Fungus','rots overtakes digests cosmic! fairyring collapses','r','A fairy ring reads as a ring: its caps glow faintly round the stardust they sow.','The blue cone stands on 31 of 32 seeds, up from 27.','16 Dec: threaded mats that grow six kinds of mushroom. 21 Dec: the blue cone rises beside a moonwater charge too (built, live with the next push).'),
('Oil','floats smothers ignites! cleaned sheen','s','A lit slick burns as a flame front racing across its surface.','Both ignites checks hold on 31 of 32 seeds.','22 Oct: a petrol film on soil. 30 Oct: colour follows thickness.'),
('Stardust','charges energizes snuffs etches','r','Each grain keeps one hue as it falls and pulses slower, so a drift stops reading as static.','39% of its cells change visibly every 50 ms, against 7% for water. Next batch.',''),
('Meteor','falls impacts! shocked! bursts vitrifies! trail!','s','A shower holds together on the way down instead of breaking up in the air.','Of 27.5 rocks in a dab, 12 stop in mid-air and 2.5 land. vitrifies holds on 25 of 32 seeds, shocked on 30, the others on 31. Next batch.',''),
('Rocket','falls lights! climbs fuses bursts','r','A lit fuse line shows a running spark you can follow along the powder.','The flame, lava and ember lighting checks last 40, 45 and 34 ticks. Next batch.',''),
('Spark','flies lights hisses','r','Hissing out over a pond leaves a small ripple ring.','Next batch.',''),
('Wellspring','drinks pours blocks~ stilled reattune','r','Its rune pulses brighter each time it drinks a new source.','A dormant spring blocks only non-sources.','')]
s=between(s,"    const materials = [","    const roleCount","    const materials = [\n"+"".join("      M(%s),\n"%", ".join("'%s'"%x for x in r) for r in R)+"    ];\n")
assert sum(len(r[1].split()) for r in R)==118 and len(R)==27
save('Roster',s)

# --- the two new boards
HEAD='''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600&amp;family=Work+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@500&amp;display=swap">
<style>
body{margin:0}
</style>
</helmet>
'''
def head(eyebrow,h,p): return f'''  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">
    <div style="font-family: 'IBM Plex Mono', monospace; font-size: 13px; letter-spacing: 0.08em; color: #f0b45a">{eyebrow}</div>
    <h2 style="margin: 0; font-family: 'Newsreader', serif; font-weight: 600; font-size: 44px; line-height: 1.1; color: #f4dfb8">{h}</h2>
    <p style="margin: 0; font-size: 16px; line-height: 1.55; color: #b9c2d3">{p}</p>
  </div>
'''
ROOT='''<div style="width: 1440px; height: %dpx; box-sizing: border-box; padding: 56px 72px; background: #0d1220; color: #e6e9f0; font-family: 'Work Sans', sans-serif; display: flex; flex-direction: column; gap: 28px">
'''
CARD='background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px; display: flex; flex-direction: column; gap: 14px'
NAME="font-family: 'Newsreader', serif; font-size: 26px; font-weight: 600; color: #f4dfb8"
def tail(w,h,vals): return f'''</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{
    return {vals};
  }}
}}
</script>
</body>
</html>
'''
E=[('Water','30 Oct','water','Deep water darkens, slow currents drift through it, and a fall breaks into streaks and foam.'),
('Fire, lava and smoke','30 Oct','heat','One heat scale for everything hot. Lava is a dark skin with heat breaking through, and smoke hangs as a soft cloud.'),
('Moonwater and oil','30 Oct','liq','Moonwater deepens to violet. A thin slick of oil shimmers with colour, and a pool of it goes near black.'),
('Stone, wood, ice, sand, soil','31 Oct','sol','Each solid breaks its own way: cracked faces, upright grain round knots, long fractures in blue ice.'),
('Moss, fungus and mushrooms','16 Dec','liv','Mats became threaded and grow whole mushrooms: here a penny bun, and the blue cone on the mat fed with moonwater.'),
('The meadow','16 and 17 Dec','mea','Heads lit as domes, leafier stalks, pollen in each flower’s own tint. One planting, 40 seconds old.')]
H=1900
cards="".join("        { name: '%s', when: '%s', before: '%s', now: '%s', note: '%s' },\n"%(n,w,b(k+'B'),b(k+'N'),t) for n,w,k,t in E)
row=lambda src,label,col,extra: f'''        <div style="display: flex; flex-direction: column; gap: 6px">
          <div style="font-size: 12px; color: {col}">{label}</div>
          <img src="{{{{item.{src}}}}}" alt="{{{{item.name}}}}, {label.lower()}" style="width: 368px; height: 184px; image-rendering: pixelated; border-radius: 6px{extra}">
        </div>
'''
el=HEAD%'The elements since October'+ROOT%H+head('SHIPPED 30 OCTOBER TO 17 DECEMBER · THE SAME SCENE, PLAYED TWICE','A mix of realism, but still pixel art','Each pair is one scene painted the same way and played by the game of 29 October, then by the game now. The two drift apart a little because some of the rules changed too. One cell is 4 px here, a little larger than on a laptop.')
el+=f'''  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px">
    <sc-for list="{{{{elements}}}}" as="item" hint-placeholder-count="6">
      <div style="{CARD}">
        <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 12px">
          <div style="{NAME.replace('26px','24px')}">{{{{item.name}}}}</div>
          <div style="font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #a7b0c2; white-space: nowrap">{{{{item.when}}}}</div>
        </div>
{row('before','29 October','#a7b0c2','')}{row('now','Now','#f0b45a','; outline: 1px solid #f0b45a; outline-offset: 2px')}        <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #d3d9e4">{{{{item.note}}}}</p>
      </div>
    </sc-for>
  </div>
  <div style="background: #151b2c; border: 1px solid #26304a; border-radius: 14px; padding: 20px; display: flex; gap: 32px; align-items: center">
    <img src="{b('six')}" alt="The six mushrooms in a row: fly agaric, penny bun, inky cap, lilac parasol, chanterelle and blue cone" style="width: 616px; height: 152px; image-rendering: pixelated; border-radius: 6px">
    <div style="display: flex; flex-direction: column; gap: 10px">
      <div style="{NAME}">The six mushrooms</div>
      <p style="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4">Fly agaric, penny bun, inky cap, lilac parasol, chanterelle and the blue cone. Only a mat fed with moonwater grows the blue cone. It used to lose the race to an ordinary mushroom on 5 plantings in 32. Since 21 December it also rises up to four cells from the charge, and misses on 1 in 32. That last change is built and goes live with the next push.</p>
    </div>
  </div>
'''+tail(1440,H,"{\n      elements: [\n"+cards+"      ],\n    }")
save('Elements',el)

H2=1260
nx=HEAD%'Next: stardust, meteor, rocket, spark'+ROOT%H2+head('NOT BUILT · MEASURED 21 DECEMBER','Next: stardust, meteor, rocket and spark','The last four elements without a realism pass. The design review measured each one in play. Two need work, and two already read well.')
nx+=f'''  <div style="display: grid; grid-template-columns: 380px minmax(0, 1fr); gap: 20px">
    <div style="{CARD}">
      <div style="{NAME}">Stardust flickers like static</div>
      <img src="{b('dust')}" alt="A drift of stardust close up: every grain a different pale colour" style="width: 338px; height: 258px; image-rendering: pixelated; border-radius: 6px">
      <p style="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4">39% of its cells change visibly every twentieth of a second, against 7% for water and none for sand. Its colour depends on where a grain is, so each grain changes colour every time it falls a cell.</p>
      <p style="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4"><span style="color: #f4dfb8; font-weight: 600">The fix:</span> let a grain keep its hue and pulse slower. Renderer only, so nothing about play changes.</p>
    </div>
    <div style="{CARD}">
      <div style="{NAME}">A meteor shower breaks up in mid-air</div>
      <img src="{b('meteor')}" alt="Six moments of one meteor dab. Top row, today: the rocks scatter and hang. Bottom row, a mock: the shower stays together lower down." style="width: 100%; height: auto; border-radius: 6px">
      <p style="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4">Top row is the game now, bottom row a mock. Of 27.5 rocks in a default dab, 12 stop in the air and 2.5 reach the ground, because a rock cannot fall through the sparks shed by the one below it. Letting it cut the mid-air stops to about 1 and kept the shower together, but only 3.9 landed, so it is half a fix. It changes the game’s rules, so it needs your yes.</p>
    </div>
  </div>
  <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px">
    <div style="{CARD}; gap: 8px">
      <div style="{NAME.replace('26px','22px')}">Leave alone: rocket and spark</div>
      <p style="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4">A rocket volley and its shell already read well. One dab of meteor over powder made a star rocket on all 32 seeds, from every height tried.</p>
    </div>
    <div style="{CARD}; gap: 8px">
      <div style="{NAME.replace('26px','22px')}">After that: light that fades with distance</div>
      <p style="margin: 0; font-size: 14px; line-height: 1.55; color: #d3d9e4">One idea shared by everything that glows, so a fire lights the water and stone beside it.</p>
    </div>
  </div>
'''+tail(1440,H2,'{}')
save('Next',nx)

# --- the index: everything below Main moves down 220, new boards go under Depth
c=json.load(open(SRC+'canvas.json')); bd=c['boards']; D=260
bd['Main.dc.html']['h']=1340; bd['Reshape.dc.html'].update(h=800,title='Two species that needed a new shape'); bd['Life.dc.html']['y']+=D; bd['Life.dc.html']['h']=800
bd['States.dc.html']['y']+=D; bd['States.dc.html']['h']=940; bd['Depth.dc.html'].update(h=2010,title='Flowers with more depth: the October choice')
bd['Shortlist.dc.html']['y']+=D+80; bd['Shortlist.dc.html']['title']='The eight things, and what became of them'; bd['Roster.dc.html']['y']+=D+80; bd['Roster.dc.html']['h']=2880; bd['Shortlist.dc.html']['h']=1140
c['notes']['interactions']['y']+=D+80
y=bd['Shortlist.dc.html']['y']
bd['Elements.dc.html']={"x":3040,"y":y,"w":1440,"h":1900,"title":"The elements since October"}
bd['Next.dc.html']={"x":4560,"y":y,"w":1440,"h":H2,"title":"Next: stardust, meteor, rocket, spark"}
c['notes']['elements']={"x":3040,"y":c['notes']['interactions']['y'],"text":"The elements","kind":"title1","maxW":2960}
c['order']+=['Elements.dc.html','Next.dc.html']
json.dump(c,open(OUT+'canvas.json','w'),indent=2,ensure_ascii=False)
for k,v in bd.items(): print(k,v['x'],v['y'],v['w'],v['h'])
