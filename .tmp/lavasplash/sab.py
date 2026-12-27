# Break the lava splash one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/lavasplash/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/landingDust.ts"
SH="app/src/rendering/shapeLanguage.ts"; WK="app/src/rendering/wakes.ts"
S={
"no-splash":("cargo",RS,"if is_water_like(under) || under == Material::Lava as u8 {","if is_water_like(under) {"),
"any-width":("cargo",RS,"[-2, 2].iter().any(|dx| self.pond_top(x + dx, y, lava, next).is_none())","!lava && [-2, 2].iter().any(|dx| self.pond_top(x + dx, y, lava, next).is_none())"),
"too-thin":("cargo",RS,"(lava || still(top + 1)).then_some(top)","still(top + 1).then_some(top)"),
"js-dug":("parity",TS,"const LAVA_DUG = 9;","const LAVA_DUG = 8;"),
"no-big-blob":("cargo",RS,"        all.push(middle);\n        for row in 1..","        for row in 1.."),
"big-early":("cargo",RS,"const LAVA_BIG_LATE: [i32; 2] = [27, 30];","const LAVA_BIG_LATE: [i32; 2] = [4, 4];"),
"no-blobs":("cargo",RS,"for at in 0..if big { 6 } else { 4 } {","for at in 0..0 {"),
"never-big":("cargo",RS,"let big = rocks >= SPLASH_SHOWER;","let big = !lava && rocks >= SPLASH_SHOWER;"),
"one-side":("cargo",RS,"all.extend([1, -1].map(|way| vec![Self::molten(part, row, big, way)]));","all.extend([1, 1].map(|way| vec![Self::molten(part, row, big, way)]));"),
"wades":("cargo",RS,"        self.fly_lava(next);\n",""),
"lights":("cargo",RS,"cell.kind == Material::Lava as u8 && !is_airborne(cell) || cell.kind == Material::Meteor","cell.kind == Material::Lava as u8 || cell.kind == Material::Meteor"),
"scorches":("cargo",RS,"x if x == Material::Lava as u8 && !is_airborne(cell) => {","x if x == Material::Lava as u8 => {"),
"boils":("cargo",RS,"if !is_moonwater && other.kind == Material::Lava as u8 && !is_airborne(other) {","if !is_moonwater && other.kind == Material::Lava as u8 {"),
"lands-hot":("cargo",RS,"        if pool.is_none() && !is_still(under, true) {","        if false {"),
"lands-cold":("cargo",RS,"        if pool.is_none() && !is_still(under, true) {","        if true {"),
"bare-bed-rock":("cargo",RS,"        let pool = from.filter(|splash| splash.holds(x, y + 1 + rubble));","        let pool: Option<&Splash> = None;"),
"unscorched":("cargo",RS,"            next[to].flags = FLAG_SCORCHED;\n            return;","            return;"),
"no-lump":("cargo",RS,"            next[to].flags |= FLAG_LUMP;\n","            let _ = &next[to];\n"),
"lump-forever":("cargo",RS,"            next[idx].flags &= !FLAG_LUMP;\n","            return;\n"),
"lump-flows":("cargo",RS,"            if cell.age < LUMP_HOLDS + LUMP_VARIES * cell.variant as u16 {","            if false {"),
"spreads-out":("cargo",RS,"let out = if lands > room { spray.out * room / lands } else { spray.out };","let out = spray.out;"),
"too-tight":("cargo",RS,"let room = (reach - far.root.abs()).max(0);","let room = (reach - far.root.abs()).max(0) / 3;"),
"gap-is-bank":("cargo",RS,"const LAVA_GAP: i32 = 3;","const LAVA_GAP: i32 = 0;"),
"spires":("cargo",RS,"        next.swap(to, best.1);\n","        let _ = best.1;\n"),
"floor-floats":("cargo",RS,"let lone = is_mote(next[idx].kind) || self.is_lone(idx, next);","let lone = true;"),
"dust-sinks":("cargo",RS," || lone && is_still(next[above], true) && self.is_heaving(x) {"," {"),
"eats-smoke":("cargo",RS,"            if is_mote(next[to].kind) || is_gas(next[to].kind) {","            if is_mote(next[to].kind) {"),
"eats-dust":("cargo",RS,"            if is_mote(next[to].kind) || is_gas(next[to].kind) {","            if is_gas(next[to].kind) {"),
"through-solid":("cargo",RS,"                    to = Some(self.idx(nx as u32, ny as u32));\n                } else if !(","                    to = Some(self.idx(nx as u32, ny as u32));\n                } else if ny < 0 && !("),
"load-hangs":("cargo",RS,"            if is_airborne(self.cells[idx]) {","            if is_water_like(self.cells[idx].kind) && is_airborne(self.cells[idx]) {"),
"rock-stops":("cargo",RS,"            if is_airborne(next[below]) {","            if is_water_like(next[below].kind) && is_airborne(next[below]) {"),
"lump-bit":("cargo",RS,"next[to].flags = next[to].flags & !FLAG_BIG_SPLASH | flags;","next[to].flags |= flags;"),
"flies-unfitted":("cargo",RS,"                let spray = splash.fit(spray);\n",""),
"foot-on-bank":("cargo",RS,"let moves = if spray.is_blob() {","let moves = if false {"),
"rubble-is-bank":("cargo",RS,"under.kind == Material::Lava as u8 { LAVA_HEAP } else { 0 };","under.kind == Material::Lava as u8 { 0 } else { 0 };"),
"too-big":("cargo",RS,"if splash.size > 1 && lumps as i32 > left {","if false && lumps as i32 > left {"),
"no-melt":("cargo",RS,"&& self.chance(LAVA_MELTS_STARDUST)","&& false"),
"melt-slow":("cargo",RS,"const LAVA_MELTS_STARDUST: u32 = 40;","const LAVA_MELTS_STARDUST: u32 = 900;"),
"js-no-melt":("parity",TS,"&& this.chance(LAVA_MELTS_STARDUST)","&& false"),
"js-melts-over":("parity",TS,"other === MATERIAL.Stardust && next[nidx] === MATERIAL.Stardust && this.chance(LAVA","other === MATERIAL.Stardust && this.chance(LAVA"),
"robs-next-pool":("cargo",RS,"if lava && !splash.holds(x, splash.y) {","if false {"),
"crown-next-door":("cargo",RS,"splash.holds(from, splash.y) && self.pond_top(from","self.pond_top(from"),
"counts-next-west":("parity",TS,"Math.max(-wide, -splash.reach[0])","-wide"),
"counts-next-pool":("parity",TS,"off <= Math.min(wide, splash.reach[1])","off <= wide"),
"js-robs":("parity",TS,"if (lava && !holds(splash, cx, y)) continue;\n",""),
"lopsided":("cargo",RS,"if splash.size > 1 && lumps as i32 > left {","if splash.size >= LAVA_ROCK && lumps as i32 > left {"),
"js-size":("parity",TS,"if (splash.size > 1 && goes","if (splash.size >= LAVA_ROCK && goes"),
"cut-short":("cargo",RS,"                    if group.len() as i32 > left {\n                        continue;\n                    }\n",""),
"crown-takes-all":("cargo",RS,"self.lava_to_throw(splash, next) - blobs } else","self.lava_to_throw(splash, next) - 0 * blobs } else"),
"no-handover":("cargo",RS,"if due && up >= 1 && there.kind","if false && there.kind"),
"no-beside":("cargo",RS,"if lava { SPRAY_BESIDE.len() } else { 1 }","1"),
"thin-full-height":("cargo",RS,".map_or(100, |thin| thin.0);",".map_or(100, |_| 100);"),
"last-layer":("cargo",RS,"(lava && splash.size == 1 || is_still","(is_still"),
"bares-bed":("cargo",RS,"if splash.size > 1 { 1 } else { 0 });","0);"),
"js-bit":("parity",TS,"& ~BIG_SPLASH) | flags)",") | flags)"),
"js-keeps":("parity",TS,"const LAVA_KEEPS = 2;","const LAVA_KEEPS = 3;"),
"js-later":("parity",TS,"const LAVA_LATER = 4;","const LAVA_LATER = 3;"),
"js-far":("parity",TS,"[2, 2, 0, 0, 2, 4]","[2, 2, 0, 0, 0, 4]"),
"js-rubble":("parity",TS,"? LAVA_HEAP : 0;","? 0 : 0;"),
"js-thin-bowl":("parity",TS,"const LAVA_THIN_BOWL: readonly number[] = [14];","const LAVA_THIN_BOWL: readonly number[] = [12];"),
"js-thin-string":("parity",TS,"const LAVA_THIN_STRING = 6;","const LAVA_THIN_STRING = 2;"),
"scraped":("cargo",RS,"x + if lava { spray.root } else { spray.foot }, y)","x + spray.foot, y)"),
"js-root":("parity",TS,"(lava ? spray.root : spray.foot)","spray.foot"),
"past-lava":("cargo",RS,"    lies_loose(cell) || is_still(cell, lava) ||","    lies_loose(cell) || cell.kind == Material::Lava as u8 || is_still(cell, lava) ||"),
"js-past-lava":("parity",TS,"  return liesLoose(cells, idx) || isStill(cells, idx, lava) ||","  return liesLoose(cells, idx) || waterLike(cells[idx]) || isStill(cells, idx, lava) ||"),
"jumpy":("probe",SH,"Math.max(0.2, hot - (age % SPRAY_TICKS) * cools)","Math.max(0.2, hot - (age % SPRAY_TICKS > 20 ? 0.4 : 0) - (age % SPRAY_TICKS) * cools)"),
"levels-lava":("cargo",RS,"any(|splash| !splash.lava && !splash.sprung && (splash.x","any(|splash| !splash.sprung && (splash.x"),
"js-no-throw":("parity",TS,"    this.flyLava(next);\n",""),
"js-nearest":("parity3",TS,"if (!from || Math.abs(dx) < Math.abs(from.dx)) from","if (!from) from"),
"js-gap":("parity",TS,"const LAVA_GAP = 3;","const LAVA_GAP = 1;"),
"js-heap":("parity",TS,"const LAVA_HEAP = 4;","const LAVA_HEAP = 5;"),
"js-edge":("parity",TS,"const LAVA_EDGE = 9;","const LAVA_EDGE = 8;"),
"js-gas":("parity",TS,"if (isMote(next[to]) || isGas(next[to])) next.copyWithin","if (isMote(next[to])) next.copyWithin"),
"js-lone":("parity",TS,"const lone = isMote(next[idx]) || this.isLone(idx, next);","const lone = true;"),
"js-lump":("parity2",TS,"const LUMP_VARIES = 8;","const LUMP_VARIES = 7;"),
"js-load":("parity2",TS,"      if (isAirborne(sanitized, idx)) writeU16","      if (false) writeU16"),
"plain":("probe",SH,"  if (flags & AIRBORNE) return moltenColor(context);\n",""),
"no-cooling":("probe",SH,"hot - (age % SPRAY_TICKS) * cools)","hot)"),
"dull-big":("probe",SH,"  [0.95, 0.0055], [0.84","  [0.70, 0.0055], [0.84"),
"dark":("probe",SH,"return heatColor(Math.max(0.2, hot","return heatColor(Math.max(0, 0.1 * hot"),
"plain-lump":("probe",SH,"  if (flags & LAVA_LUMP) return heatColor(Math.max(0.16, 0.8 - age * 0.009 - (variant & 3) * 0.03));\n",""),
"part-lost":("probe",SH,"[0.84, 0.0065], [0.77, 0.0065], [0.7, 0.0065]","[0.84, 0.0065], [0.77, 0.0065]"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","lava","splash","pool","thrown","pond","blob","landings"]; cwd=d+"/sim"
    elif g.startswith("parity"):
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"lava throw" if g=="parity" else "in lava at once" if g=="parity3" else "lava saved in the air"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g.startswith("parity") else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=8; W=min(W,len(names))
bad=[(n,open(f'{R}/{S[n][1]}').read().count(S[n][2])) for n in names if open(f'{R}/{S[n][1]}').read().count(S[n][2])!=1]
if bad: sys.exit(f'patterns: {bad}')
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
