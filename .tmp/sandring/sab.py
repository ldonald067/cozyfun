# Break the ink one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/sandring/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/landingDust.ts"
S={
"no-throw":("cargo",RS,"            self.throw_sand(x, ground, old, next);\n",""),
"no-hop":("cargo",RS,"next[idx].age = SAND_HOPS + (self.rand() % SAND_STARTS as u32) as u16;","next[idx].age = SAND_FALLS;"),
"no-climb":("cargo",RS,"            return [(if self.chance(3) { away } else { 0 }, -1), (0, -1), (away, -1), (away, 0)];","            return [(away, 0), (away, 1), (0, 1), STILL];"),
"flies-in":("cargo",RS,"else { dx > 0 };\n                next[at].age","else { dx < 0 };\n                next[at].age"),
"one-side":("cargo",RS,"let dx = if step % 2 == 1 { side * off } else { -side * off };","let dx = off;"),
"path-dug":("cargo",RS,"cell.kind == Material::Stone as u8 && cell.age < PEBBLE_AGE","cell.kind == Material::Stone as u8"),
"pebble-shelters":("cargo",RS,"cell.kind == Material::Stone as u8 && cell.age < PEBBLE_AGE","false"),
"frozen-centre":("cargo",RS,"(cell.kind == Material::Sand as u8 && old[at].flags & FLAG_FROZEN == 0)","(cell.kind == Material::Sand as u8)"),
"frozen-side":("cargo",RS,"                if old[at].flags & FLAG_FROZEN != 0 {\n                    break;\n                }\n",""),
"digs-under":("cargo",RS,"if left == SAND_DUG[off as usize] && lies_loose(next[at]) {","if left == SAND_DUG[off as usize] {"),
"no-glass":("cargo",RS,"if off < 2 && !self.chance(PIT_STAYS_SAND) {","if false {"),
"any-glass":("cargo",RS,"|| (cell.kind == Material::Glass as u8 && on_sand());","|| (cell.kind == Material::Glass as u8 && (on_sand() || true));"),
"overwritten":("cargo",RS,"if target_next.kind == Material::Sand as u8 && target_next.flags & FLAG_THROWN != 0 {","if false {"),
"burnt":("cargo",RS,"&& (struck.is_some() || next[nidx].flags & FLAG_THROWN != 0)","&& struck.is_some()"),
"no-wait":("cargo",RS,"            && above.is_some_and(|i| is_sand(next[i]))\n            && !beside","            && false && above.is_some_and(|i| is_sand(next[i]))\n            && !beside"),
"never-rests":("cargo",RS,"        next[idx].flags &= !(FLAG_THROWN | FLAG_DRIFT_EAST);\n",""),
"ghost-glass":("cargo",RS,"                && next[nidx].kind == Material::Sand as u8\n                && self.chance(METEOR_GLASSES_SAND)","                && self.chance(METEOR_GLASSES_SAND)"),
"moves-over":("cargo",RS,"if open && self.try_move(idx, x + dx, y + dy, cell, old, next, true) {\n                return;","if (open || self.in_bounds(x + dx, y + dy) && old[self.idx((x + dx) as u32, (y + dy) as u32)].is_empty()) && self.try_move(idx, x + dx, y + dy, cell, old, next, true) {\n                return;"),
"js-no-throw":("parity",TS,"    if (struck >= 0) this.throwSand(x, struck, old, next);\n",""),
"js-side":("parity",TS,"const dx = step % 2 === 1 ? side * off : -side * off;","const dx = step % 2 === 1 ? -side * off : side * off;"),
"js-roll-order":("parity",TS,"if (off < 2 && !this.chance(PIT_STAYS_SAND))","if (!this.chance(PIT_STAYS_SAND) && off < 2)"),
"js-pebble":("parity",TS,"cells[idx] === MATERIAL.Stone && readU16(cells, idx + 2) < PEBBLE_AGE","cells[idx] === MATERIAL.Stone"),
"js-over":("parity",TS,"    if (next[target] === MATERIAL.Sand && readU16(next, target + 6) & SAND_THROWN) return false;\n",""),
"js-burnt":("parity",TS,"(struck >= 0 || readU16(next, nidx + 6) & SAND_THROWN)","struck >= 0"),
"js-late":("parity",TS,"this.chance(BURIED_SAND_LATE) ? SAND_CLIMBS : age % SAND_STARTS","this.chance(BURIED_SAND_LATE) ? SAND_CLIMBS : age"),
"js-settle":("parity",TS,"const settle: [number, number][] = [[0, 1], [away, 1], [-away, 1]];","const settle: [number, number][] = [[0, 1], [-away, 1], [away, 1]];"),
"js-hop":("parity",TS,"writeU16(next, idx + 2, SAND_HOPS + (this.rand() % SAND_STARTS));","writeU16(next, idx + 2, SAND_HOPS);"),
"js-glass-floor":("parity",TS,"        (next[at] === MATERIAL.Glass && this.inBounds(x, ground + 1) && next[this.index(x, ground + 1)] === MATERIAL.Sand);","        false;"),
"dust-on-sand":("probe",L,"  if (cells[at] === MATERIAL.Sand || (cells[at]","  if ((cells[at]"),
"no-dust-on-ice-sand":("probe",L,"return Boolean((readU16(cells, at + 6) | readU16(cells, under + 6)) & CELL_FLAG.Frozen);","return false;"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","sand","landing","dent","grain","glass_floor","meteor"]; cwd=d+"/sim"
    elif g=="parity":
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"landing on sand"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g=="parity" else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=5
bad=[(n,open(f'{R}/{S[n][1]}').read().count(S[n][2])) for n in names if open(f'{R}/{S[n][1]}').read().count(S[n][2])!=1]
if bad: sys.exit(f'patterns: {bad}')
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
