# Break the ink one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/shake/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/shapeLanguage.ts"
S={
"no-shake":("cargo",RS,"        self.shake_flowers(x, y, old, next);\n",""),
"takes-the-petal":("cargo",RS,"                let face = faces[self.rand() as usize % open];\n","                let face = faces[self.rand() as usize % open];\n                next[idx] = Cell::empty();\n"),
"crown-shakes":("cargo",RS,"flower.flags & (FLAG_ROOTED | FLAG_FROZEN) != 0","flower.flags & FLAG_FROZEN != 0"),
"frozen-shakes":("cargo",RS,"flower.flags & (FLAG_ROOTED | FLAG_FROZEN) != 0","flower.flags & FLAG_ROOTED != 0"),
"blows-in":("cargo",RS,"if fx >= x { FLAG_DRIFT_EAST } else { 0 }","if fx < x { FLAG_DRIFT_EAST } else { 0 }"),
"one-species":("cargo",RS,"Cell::new(Material::Pollen as u8, flower.variant, if petal","Cell::new(Material::Pollen as u8, 0, if petal"),
"stale-petal":("cargo",RS,"if petal { flower.energy } else { 150 }","150"),
"loses-moon":("cargo",RS,"next[face].flags = (flower.flags & FLAG_COSMIC)\n                    | FLAG_WINDBORNE","next[face].flags = FLAG_WINDBORNE"),
"no-shelter":("cargo",RS,"        thick >= GUST_SHELTER\n","        thick > 999\n"),
"one-shelters":("cargo",RS,"const GUST_SHELTER: u32 = 2;","const GUST_SHELTER: u32 = 1;"),
"sand-stops":("cargo",RS,"fn stops_gust(kind: u8) -> bool {\n    kind","fn stops_gust(kind: u8) -> bool {\n    kind == Material::Sand as u8 || kind"),
"wood-passes":("cargo",RS,"        || kind == Material::Glass as u8\n        || kind == Material::Wood as u8\n}\n\n/// Pollen","        || kind == Material::Glass as u8\n}\n\n/// Pollen"),
"no-climb":("cargo",RS,"const GUST_CLIMBS: i32 = 4;","const GUST_CLIMBS: i32 = 0;"),
"through-roof":("cargo",RS," && !stops_gust(old[self.idx(x as u32, (top - 1) as u32)].kind) {"," {"),
"never-rises":("cargo",RS,"(dx, if self.chance(6) { 0 } else { -1 }), (0, -1), STILL]","(dx, if self.chance(6) { 0 } else { 1 }), (0, -1), STILL]"),
"no-hang":("cargo",RS,"            if cell.age < POLLEN_HANGS {\n                return [STILL; 3];","            if cell.age < POLLEN_HANGS {\n                return [(away, 0), STILL, STILL];"),
"never-blows":("cargo",RS,"return [(away, if self.chance(8) { 1 } else { 0 }), (away, -1), (0, -1)];","return [(0, if self.chance(8) { 1 } else { 0 }), STILL, (0, -1)];"),
"petal-drops":("cargo",RS,"return [(away, if self.chance(3) { 0 } else { -1 }), (away, 0), (0, -1)];","return [(0, 1), (away, 0), (0, -1)];"),
"petal-stops":("cargo",RS,"return [(away, if self.chance(3) { 1 } else { 0 }), (away, 0), (0, 1)];","return [(0, if self.chance(3) { 1 } else { 0 }), STILL, (0, 1)];"),
"never-settles":("cargo",RS,"[(if self.chance(2) { away } else { 0 }, 1), (0, 1), STILL]","[(if self.chance(2) { away } else { 0 }, 0), STILL, STILL]"),
"mark-stripped":("cargo",RS,"    | FLAG_BEDDED\n    | FLAG_WINDBORNE\n","    | FLAG_BEDDED\n"),
"js-no-shake":("parity",TS,"    this.shakeFlowers(x, y, old, next);\n",""),
"js-reach":("parity",TS,"const GUST_REACH = 26;","const GUST_REACH = 25;"),
"js-above":("parity",TS,"const GUST_ABOVE = 34;","const GUST_ABOVE = 12;"),
"js-shelter":("parity",TS,"  return thick >= GUST_SHELTER;","  return thick > 99;"),
"js-climb":("parity",TS,"const GUST_CLIMBS = 4;","const GUST_CLIMBS = 0;"),
"js-order":("parity",TS,"        if (!petal && !this.chance(POLLEN_SHAKES","        if (!this.chance(POLLEN_SHAKES"),
"js-faces":("parity",TS,"[[0, 1], [1, 0], [-1, 0], [0, -1]];\nconst PETAL_SHAKES","[[0, 1], [-1, 0], [1, 0], [0, -1]];\nconst PETAL_SHAKES"),
"js-energy":("parity",TS,"petal ? readU16(old, idx + 4) : 150","150"),
"js-tie":("parity",TS,"(fx >= x ? CELL_FLAG.DriftEast : 0)","(fx > x ? CELL_FLAG.DriftEast : 0)"),
"js-odd":("parity",TS,"const odd = this.ticks % 2 === 1;","const odd = this.ticks % 2 === 0;"),
"js-roll-anyway":("parity",TS,"      if (age < PETAL_SAILS) return odd ?","      this.rand(); if (age < PETAL_SAILS) return odd ?"),
"js-settles":("parity",TS,"const PETAL_SETTLES = 80;","const PETAL_SETTLES = 81;"),
"js-hangs":("parity",TS,"const POLLEN_HANGS = 24;","const POLLEN_HANGS = 23;"),
"no-burn":("cargo",RS,"            if under == Material::Pollen as u8 {\n                next[below] = Cell::empty();\n                return;\n            }\n",""),
"js-no-burn":("parity",TS,"        next.fill(0, below, below + CELL_STRIDE);\n","        \n"),
"dead-petals":("probe",L,"flags & CELL_FLAG.Windborne ? bloomFade(energy) : BLOOM_FULL_FADE","BLOOM_FULL_FADE"),
"all-fresh":("probe",L,"flags & CELL_FLAG.Windborne ? bloomFade(energy) : BLOOM_FULL_FADE","0"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","gust","shaken","shakes","shelters","falls_through"]; cwd=d+"/sim"
    elif g=="parity":
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"shakes petals"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g=="parity" else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=4
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
