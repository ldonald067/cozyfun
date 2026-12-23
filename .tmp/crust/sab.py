# Break the new rock one way at a time; every one of these must be caught. python3 sab.py [names]
import os,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/crust/sab"; A="app/src/"; F=A+"rendering/freshCrust.ts"; C=A+"rendering/castLight.ts"; L=A+"rendering/shapeLanguage.ts"; N=A+"renderer.ts"
S={"never-coloured":(L,"  if (heat > 0) {\n    const breath","  if (heat > 9) {\n    const breath"),
"no-haze":(N,"    if (heat > 0) {","    if (heat > 9) {"),
"haze-forever":(N,"variant, age, flags) : 0;\n    if (heat > 0) {","variant, age, flags) : 0;\n    if (heat > 0 || (kind === MATERIAL.Stone && flags)) {","130 * heat * heat","130"),
"lights-nothing":(C,"const CRUST_BURNS = 0.4;","const CRUST_BURNS = 0;"),
"over-bright":(C,"const CRUST_BURNS = 0.4;","const CRUST_BURNS = 1.6;"),
"lit-by-itself":(C,"      if (kind === MATERIAL.Stone) share -= ","      if (kind === MATERIAL.Stone) share -= 0 * "),
"even-cooling":(F,"(mass / AROUND.length) * HEART","0.6 * HEART"),
"inside-out":(F,"(mass / AROUND.length) * HEART","(1 - mass / AROUND.length) * HEART"),
"no-splits":(F,"const SPLIT = 100;","const SPLIT = 0;"),
"wide-splits":(F,"return across - plate * PLATE === 2 + hashCell(plate, 4, 9) % 4;","return Math.abs(across - plate * PLATE - 2 - hashCell(plate, 4, 9) % 4) < 2;"),
"dotted-splits":(F,"return across - plate * PLATE === 2 + hashCell(plate, 4, 9) % 4;","return hashCell(x, y, 4) % 8 === 0;"),
"flat-splits":(F,"onSplit(x, y) ?","onSplit(y, x) ?"),
"never-cools":(F,"const COLD = SKIN + HEART + SPLIT + UNEVEN;","const COLD = 60000;","return Math.max(0, 1 - age / life);","return Math.max(0.5, 1 - age / life);"),
"a-flash":(F,"const HEART = 62;","const HEART = 10;"),
"slow-heart":(F,"const HEART = 62;","const HEART = 400;"),
"blinking":(L,"heatColor(0.2 + heat * 0.56 + breath)","heatColor(0.2 + heat * 0.56 + Math.sin(time * 0.9 + x) * 0.3)"),
"soot-glows":(F,"  if (!lava && (smoky || !wet)) return 0;\n",""),
"smoke-ignored":(F,"(smoky || !wet)","(!wet)"),
"sieve-missed":(F,"ny <= y + dy + 1; ny++","ny <= y + dy; ny++"),
"all-young-stone":(F,"age >= COLD || !(flags & CELL_FLAG.Scorched)","age >= COLD"),
"mass-is-lava-only":(F,"else if (other === MATERIAL.Stone) rock = true;","")}
def run(n):
    d=f"{D}/{n}"; shutil.rmtree(d,ignore_errors=True); os.makedirs(d+"/app"); shutil.copytree(R+"/app/src",d+"/app/src"); f,*p=S[n]; s=open(f"{d}/{f}").read()
    for a,b in zip(p[::2],p[1::2]): assert s.count(a)==1,(n,a,s.count(a)); s=s.replace(a,b)
    open(f"{d}/{f}","w").write(s); o=subprocess.run(["node",R+"/.tmp/crust/gate.mjs",d,n],capture_output=True,text=True,cwd=R); shutil.rmtree(d); return n,o.stdout or o.stderr[-600:]
names=[a for a in sys.argv[1:] if a!="-v"] or list(S)
with ThreadPoolExecutor(4) as x: got=list(x.map(run,names))
for n,o in got: print(o.rstrip() if "-v" in sys.argv else "\n".join(o.split("\n")[:3])[:330])
print(sum("CAUGHT" in o for _,o in got),"of",len(got),"caught")
