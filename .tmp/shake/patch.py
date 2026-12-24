# Scratch: the three shakes, written into a copy of the app (.tmp/shake/mock) behind SHAKE.mode. python3 patch.py
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/shake/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/shake/shake.ts",D+"/app/src/shake.ts")
def edit(f,ps):
    p=f"{D}/app/src/{f}"; s=open(p).read()
    for a,b in ps: assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
    open(p,"w").write(s)
edit("engine.ts",[
("    else writeCellBytes(next, idx, MATERIAL.Stone, cell[1]);\n    for (const nidx of this.neighbors(x, y)) {\n      if (next[nidx] === MATERIAL.Meteor) continue;","    else writeCellBytes(next, idx, MATERIAL.Stone, cell[1]);\n    shake(x, y, this.w, this.h, old, next, () => this.rand() / 4294967296);\n    for (const nidx of this.neighbors(x, y)) {\n      if (next[nidx] === MATERIAL.Meteor) continue;"),
("    if (next[idx] !== MATERIAL.Pollen) return;\n","    if (next[idx] !== MATERIAL.Pollen) return;\n    const ride = carried(readU16(cell, 2), readU16(cell, 6), this.ticks, () => this.rand() / 4294967296);\n    if (ride) { for (const [dx, dy] of ride) if ((dx || dy) && this.move(idx, x + dx, y + dy, cell, old, next)) return; return; }\n")])
s=open(f"{D}/app/src/engine.ts").read(); open(f"{D}/app/src/engine.ts","w").write('import { carried, shake } from "./shake";\n'+s)
edit("rendering/shapeLanguage.ts",[("function shedPetalColor({ variant, age,","function shedPetalColor({ energy, variant, age,"),("0.4 + Math.min(1, age / 150) * 0.25);","(energy > 160 ? 0.08 : 0.4) + Math.min(1, age / 150) * 0.25);")])
print("patched")
