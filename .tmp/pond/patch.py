# Scratch: three ways violet spreads, written into a copy of the app (.tmp/pond/mock) behind POND.mode. The JS engine only. python3 patch.py
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/pond/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/pond/pond.ts",D+"/app/src/rendering/pond.ts")
def edit(p,subs):
    s=open(p).read()
    for a,b in subs: assert s.count(a)==1,(p,a[:60],s.count(a)); s=s.replace(a,b)
    open(p,"w").write(s)
edit(D+"/app/src/engine.ts",[
("        if (kind === MATERIAL.Stardust && other === MATERIAL.Water) {\n          writeCellBytes(next, nidx, MATERIAL.Moonwater, old[nidx + 1], 130, 0, CELL_FLAG.Cosmic);","        if (kind === MATERIAL.Stardust && other === MATERIAL.Water) {\n          writeCellBytes(next, nidx, MATERIAL.Moonwater, old[nidx + 1], firstCharge(pondRnd, (nidx / CELL_STRIDE) % this.w), 0, CELL_FLAG.Cosmic);"),
("    this.shareHeat(next);\n    this.cells.set(next);","    spread(next, this.w, this.h, pondRnd);\n    this.shareHeat(next);\n    this.cells.set(next);")])
p=D+"/app/src/engine.ts"; s=open(p).read(); s='import { firstCharge, spread } from "./rendering/pond";\n'+s; s+='\nlet pondSeed = 12345;\nfunction pondRnd() { pondSeed = (Math.imul(pondSeed, 1664525) + 1013904223) >>> 0; return (pondSeed >>> 8) / 16777216; }\n'; open(p,"w").write(s)
edit(D+"/app/src/renderer.ts",[('import { drawWake, leavesWake } from "./rendering/wakes";','import { drawWake, leavesWake } from "./rendering/wakes";\nimport { ripple } from "./rendering/pond";')])
r=open(D+"/app/src/renderer.ts").read(); k=next(l for l in r.split("\n") if "layLight(" in l and "function" not in l and "import" not in l); r=r.replace(k,"  ripple(cells, width, height, engine.tickCount(), base.data);\n"+k); open(D+"/app/src/renderer.ts","w").write(r)
edit(D+"/app/src/rendering/shapeLanguage.ts",[("    if (hash % 19 === 0) out = mixRgb(out, [229, 203, 255], 0.56);\n","    if (hash % 19 === 0) out = mixRgb(out, [229, 203, 255], 0.56);\n    if (energy > 130) out = mixRgb(out, [176, 132, 255], Math.min(0.42, 0.14 + (energy - 130) / 90));\n")])
edit(D+"/app/src/rendering/shapeLanguage.ts",[("  const depth = waterDepth(cells, width, height, x, y);\n","  const depth = waterDepth(cells, width, height, x, y, true);\n")])
print("patched")
