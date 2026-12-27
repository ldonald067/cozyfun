# Break the pond splash one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/pondcrown/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/landingDust.ts"
SH="app/src/rendering/shapeLanguage.ts"; WK="app/src/rendering/wakes.ts"
S={
"no-splash-water":("cargo",RS,"                                    self.strike_pond(rock_x, y, next);\n",""),
"no-splash-violet":("cargo",RS,"                self.strike_pond(x, y + 1, next);\n",""),
"any-width":("cargo",RS,"[-2, 2].iter().any(|dx| self.pond_top(x + dx, y, next).is_none())","false"),
"any-depth":("cargo",RS,"        still(top + 1).then_some(top)\n","        Some(top)\n"),
"never-shared":("cargo",RS,"splash.beat < SPLASH_FRESH && (splash.x","false && (splash.x"),
"not-wider":("cargo",RS,"const SPLASH_SHARED_BIG: i32 = 13;","const SPLASH_SHARED_BIG: i32 = 9;"),
"never-big":("cargo",RS,"let big = rocks >= SPLASH_SHOWER;","let big = false && rocks >= SPLASH_SHOWER;"),
"jet-early":("cargo",RS,"const SPLASH_JET_LATE: i32 = 19;","const SPLASH_JET_LATE: i32 = 0;"),
"no-jet":("cargo",RS,"            let (out, up) = spray.at(t.max(0));","            if t != beat { continue; }\n            let (out, up) = spray.at(t.max(0));"),
"no-crown":("cargo",RS,"            let (out, up) = spray.at(t.max(0));","            if t == beat { continue; }\n            let (out, up) = spray.at(t.max(0));"),
"one-side":("cargo",RS,"if (spray.foot != 0 || way == 1) &&","if way == 1 &&"),
"no-ring":("cargo",RS,"if (0..RING_LASTS.len() as i32).contains(&row) {","if false && (0..RING_LASTS.len() as i32).contains(&row) {"),
"ring-flies":("cargo",RS,"        let ny = self.lowest_open(nx, y, next);\n        let afloat = self.is_open(nx, ny, next) && y - ny <= 3 && is_water_like(self.cell_or_wall(nx, ny + 1, next).kind);","        let ny = (y - 1).max(0);\n        let afloat = self.is_open(nx, ny, next);"),
"ring-in":("cargo",RS,"if next[idx].flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };\n        let nx","if next[idx].flags & FLAG_DRIFT_EAST != 0 { -1 } else { 1 };\n        let nx"),
"makes-water":("cargo",RS,"                    next.swap(from, to);\n                    next[to].age = mark as u16;","                    next[to] = next[from];\n                    next[to].age = mark as u16;"),
"flies-over":("cargo",RS,"        next.swap(idx, to);\n        if lands {","        if idx != to { next[to] = next[idx]; next[idx] = Cell::empty(); }\n        if lands {"),
"through-lid":("cargo",RS,"if !self.is_clear((x + spray.foot, y), at, next) {","if false {"),
"js-lid":("parity",TS,"      if (!this.isClear(x + spray.foot, y, cx, y - up, next)) continue;\n",""),
"never-lands":("cargo",RS,"        if lands {\n            self.land_water(to, next);\n        }",""),
"through-beam":("cargo",RS,"                lands = true;\n                break;\n",""),
"overwritten":("cargo",RS,"        if is_airborne(target_next) {\n            return false;\n        }\n",""),
"load-hangs":("cargo",RS,"            if is_airborne(self.cells[idx]) {","            if false && is_airborne(self.cells[idx]) {"),
"load-keeps-splash":("cargo",RS,"            return false;\n        }\n        self.splashes.clear();","            return false;\n        }"),
"dust-sinks":("cargo",RS,"if is_mote(next[idx].kind) && next[idx].age > 0 && is_still_water(next[above])","if false && is_still_water(next[above])"),
"dust-jumps":("cargo",RS,"if is_mote(next[idx].kind) && next[idx].age > 0 &&","if is_mote(next[idx].kind) &&"),
"no-level":("cargo",RS,"const SPLASH_LEVELS: i32 = 100;","const SPLASH_LEVELS: i32 = 1000;"),
"level-through-floor":("cargo",RS,"(y..y + 9).find(|&row| !violet(row)).filter(|&row| {","(y..y + 9).find(|&row| self.cell_or_wall(x, row, next).kind == Material::Water as u8).filter(|&row| {"),
"violet-stuck":("cargo",RS,"        let water = self.idx(x as u32, under.unwrap_or(y) as u32);","        let Some(under) = under else { return };\n        let water = self.idx(x as u32, under as u32);"),
"mists":("cargo",RS,"is_water_like(cell.kind) && !calm && self.chance(MIST_ODDS)","is_water_like(cell.kind) && self.chance(MIST_ODDS)"),
"sparks-boil":("cargo",RS,"is_water_like(old[nidx].kind) && !is_airborne(old[nidx]))","is_water_like(old[nidx].kind))"),
"rock-boils":("cargo",RS,"if is_airborne(cell) || next[nidx].kind != Material::Meteor as u8 {","if next[nidx].kind != Material::Meteor as u8 {"),
"dyed":("cargo",RS,"if other.kind == Material::Water as u8 && !is_airborne(other) {","if other.kind == Material::Water as u8 {"),
"all-hiss":("cargo",RS,"                            if !self.is_splashing(rock_x, y) {","                            if true {"),
"sprung-kept":("cargo",RS,"let sprung = next.iter().any(|cell| cell.kind == Material::Wellspring as u8);","let sprung = false;"),
"js-sprung":("parity",TS,"if (next[idx] === MATERIAL.Wellspring) sprung = true;","if (next[idx] === 99) sprung = true;"),
"js-sprung-level":("parity",TS,"(s) => !s.sprung && s.beat >= SPLASH_LEVELS","(s) => s.beat >= SPLASH_LEVELS"),
"js-no-throw":("parity",TS,"    this.throwWater(next);\n",""),
"js-shared":("parity",TS,"const shared = s.big ? SPLASH_SHARED_BIG : SPLASH_SHARED;","const shared = SPLASH_SHARED;"),
"js-dust":("parity",TS,"if (isMote(next[idx]) && readU16(next, idx + 2) > 0 && waterLike(","if (isMote(next[idx]) && waterLike("),
"js-level-violet":("parity",TS," || this.kindOrWall(x, water, next) !== MATERIAL.Water || isAirborne(next, this.index(x, water))) water = y;",") water = y;"),
"js-load":("parity2",TS,"      if (isAirborne(sanitized, idx)) writeU16","      if (false) writeU16"),
"js-calm":("parity",TS,"const SPLASH_CALMS = 70;","const SPLASH_CALMS = 69;"),
"js-jet":("parity",TS,"const SPLASH_JET_LATE = 19;","const SPLASH_JET_LATE = 18;"),
"js-foot":("parity",TS,"const SPLASH_FOOT = 40;","const SPLASH_FOOT = 41;"),
"plain":("probe",SH,"  if (kind !== MATERIAL.Oil && flags & WATER_AIRBORNE) return sprayColor(context);\n",""),
"no-edge":("probe",SH,"  return mixRgb(body, tip, Math.min(1, near ** 3 + ((variant & 3) === 0 ? 0.35 : 0)));","  return mixRgb(body, tip, 0.35);"),
"edge-below":("probe",SH,"const near = Math.max(0, 1 - (place % SPRAY_ROWS) / tall) * sheet[1];","const near = Math.min(1, (place % SPRAY_ROWS) / tall) * sheet[1];"),
"blue-violet":("probe",SH,"const violet = kind === MATERIAL.Moonwater;\n  const body","const violet = false;\n  const body"),
"ring-dull":("probe",SH,"return mixRgb(body, tip, leads ? 1 : 0.4);","return mixRgb(body, tip, 0);"),
"tall-wrong":("probe",SH,"[[40, 1], [38, 0.91]","[[30, 1], [38, 0.91]"),
"rows-wrong":("probe",SH,"export const SPRAY_ROWS = 72;","export const SPRAY_ROWS = 64;"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","pond","splash","thrown","shower","level","rock","spring_under"]; cwd=d+"/sim"
    elif g.startswith("parity"):
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"in a pond throws" if g=="parity" else "saved in the air"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g.startswith("parity") else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=5
bad=[(n,open(f'{R}/{S[n][1]}').read().count(S[n][2])) for n in names if open(f'{R}/{S[n][1]}').read().count(S[n][2])!=1]
if bad: sys.exit(f'patterns: {bad}')
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
