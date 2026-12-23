# Break the dust one way at a time; every one of these must be caught. python3 sab.py [names]
import os,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/dust/sab"; A="app/src/"; F=A+"rendering/landingDust.ts"; C=A+"rendering/castLight.ts"; L=A+"rendering/shapeLanguage.ts"; N=A+"renderer.ts"
S={"never-drawn":(N,"  drawDust(cells, width","  if (time < 0) drawDust(cells, width"),
"never-noticed":(N,"  noteLandings(engine","  if (time < 0) noteLandings(engine"),
"over-everything":(N,"    if (alpha <= pixels[at + 3]) return;\n",""),
"unlit":(N,"(field ? field.light[channel]","(field && time < 0 ? field.light[channel]"),
"faint":(F,"0.78 * (0.35 + left * 0.65)","0.16 * (0.35 + left * 0.65)"),
"stays-put":(F,"const REACH = 12;","const REACH = 2;"),
"a-flash":(F,"const LIFE = 38;","const LIFE = 14;"),
"hangs-about":(F,"const LIFE = 38;","const LIFE = 90;"),
"never-ends":(F,"rolls.filter((roll) => tick - roll.born < LIFE)","rolls.slice()","(1 - age / LIFE)","Math.max(0.3, 1 - age / LIFE)"),
"tall":(F,"(3.3 + lump * 1.7)","(13 + lump * 1.7)"),
"one-colour":(F,"color: ground < height ? dustOf(cells, width, height, x, ground, time) : ROCK_DUST","color: [170, 150, 130]"),
"through-walls":(F,"        if (out > 0 && (ground < from - STEP_UP || ground > from + STEP_DOWN)) break;\n","        if (ground < from - STEP_UP || ground > from + STEP_DOWN) { ground = from; continue; }\n"),
"over-walls":(F,"const STEP_UP = 2;","const STEP_UP = 12;"),
"off-ledges":(F," || ground > from + STEP_DOWN)) break;",")) break;"),
"flat-only":(F,"const STEP_UP = 2;","const STEP_UP = 0;"),
"dust-on-water":(F,"  MATERIAL.Moss, MATERIAL.Fungus, MATERIAL.Seed, MATERIAL.Ice, MATERIAL.Glass\n","  MATERIAL.Moss, MATERIAL.Fungus, MATERIAL.Seed, MATERIAL.Ice, MATERIAL.Glass, MATERIAL.Water, MATERIAL.Steam\n"),
"midair":(F,"return LOOSE.has(cells[at]) ? -1 : under;","return LOOSE.has(cells[at]) ? ground : under;"),
"pebble-coloured":(F,"readU16(cells, at + 2) < PEBBLE_AGE) continue;","readU16(cells, at + 2) < 0) continue;"),
"any-new-stone":(F,"falling = lights.filter((i) => cells[i * CELL_STRIDE] === MATERIAL.Meteor);","falling = Array.from({ length: width * height }, (_, i) => i).filter((i) => cells[i * CELL_STRIDE] === MATERIAL.Meteor || cells[i * CELL_STRIDE] === MATERIAL.Empty);"),
"every-board":(F,"engine !== board || tick < seen || tick > seen + 3","tick < seen || tick > seen + 3"),
"outlives-a-skip":(F," || tick > seen + 3",""),
"forgets-when-paused":(F,"engine !== board || tick < seen ||","engine !== board || tick <= seen ||"),
"never-forgets":(F,"  board = null;\n}","}"),
"load-not-told":(A+"App.tsx","      forgetLandings();\n    }\n    setStatus(result.loaded ? \"browser","    }\n    setStatus(result.loaded ? \"browser"),
"no-floor":(F,"  if (ground >= height) return height;","  if (ground >= height) return -1;"),
"dust-on-oil":(F,"MATERIAL.Ice, MATERIAL.Glass\n]","MATERIAL.Ice, MATERIAL.Glass, MATERIAL.Oil, MATERIAL.Lava\n]"),
"no-merging":(F,"const AT_ONCE = 5;","const AT_ONCE = 0;")}
def run(n):
    d=f"{D}/{n}"; shutil.rmtree(d,ignore_errors=True); os.makedirs(d+"/app"); shutil.copytree(R+"/app/src",d+"/app/src"); f,*p=S[n]; s=open(f"{d}/{f}").read()
    for a,b in zip(p[::2],p[1::2]): assert s.count(a)==1,(n,a,s.count(a)); s=s.replace(a,b)
    open(f"{d}/{f}","w").write(s); o=subprocess.run(["node",R+"/.tmp/dust/gate.mjs",d,n],capture_output=True,text=True,cwd=R); shutil.rmtree(d); return n,o.stdout or o.stderr[-600:]
names=[a for a in sys.argv[1:] if a!="-v"] or list(S)
for n in names:
    f,*q=S[n]; t=open(R+'/'+f).read()
    for a,b in zip(q[::2],q[1::2]):
        if t.count(a)!=1: print('stale patch',n,repr(a[:60]),t.count(a)); sys.exit(1)
with ThreadPoolExecutor(4) as x: got=list(x.map(run,names))
for n,o in got: print(o.rstrip() if "-v" in sys.argv else "\n".join(o.split("\n")[:3])[:330])
print(sum("CAUGHT" in o for _,o in got),"of",len(got),"caught")
