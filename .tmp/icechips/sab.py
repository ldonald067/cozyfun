# Break the ink one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/icechips/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/landingDust.ts"
SH="app/src/rendering/shapeLanguage.ts"; WK="app/src/rendering/wakes.ts"
S={
"no-crack":("cargo",RS,"            self.crack_ice(x, ground, next);\n",""),
"no-break":("cargo",RS,"            self.break_ice(x, ground, next);\n",""),
"no-loose":("cargo",RS,"self.loosen_ice(cx, y, ax > 0, wait, next);",""),
"loose-early":("cargo",RS,"next[at].age = SPLINTER_GOES - 3 - wait - (self.rand() % 3) as u16;","next[at].age = SPLINTER_GOES - 3 - (self.rand() % 3) as u16;"),
"no-race":("cargo",RS,"next[at].age = CRACK_SHOWS - wait;","next[at].age = CRACK_SHOWS;"),
"never-heals":("cargo",RS,"                        next[idx].flags &= !FLAG_CRACKED;\n",""),
"many-stars":("cargo",RS,"cell.flags & FLAG_CRACKED != 0 && cell.age < CRACK_FRESH","false"),
"one-star-ever":("cargo",RS,"cell.flags & FLAG_CRACKED != 0 && cell.age < CRACK_FRESH","cell.flags & FLAG_CRACKED != 0"),
"far-shared":("cargo",RS,"const CRACK_SHARED: i32 = 12;","const CRACK_SHARED: i32 = 60;"),
"no-dip":("cargo",RS,"(cy..=cy + CRACK_BENDS).find(is_ice)","(cy..=cy).find(is_ice)"),
"no-turn":("cargo",RS,"if ay < CRACK_SHALLOW { CRACK_BENDS } else { 0 };","0;"),
"goes-in":("cargo",RS,"let east = if dx == 0 { self.chance(2) } else { dx > 0 };\n                next[at].age = SPLINTER_GOES","let east = if dx == 0 { self.chance(2) } else { dx < 0 };\n                next[at].age = SPLINTER_GOES"),
"loose-in":("cargo",RS,"self.loosen_ice(cx, y, ax > 0,","self.loosen_ice(cx, y, ax < 0,"),
"digs-under":("cargo",RS,"if left == ICE_BROKEN[off as usize] && lies_loose(next[at]) {","if left == ICE_BROKEN[off as usize] {"),
"loose-under":("cargo",RS,"if bare && next[at].flags & FLAG_SPLINTER == 0 {","if next[at].flags & FLAG_SPLINTER == 0 {"),
"pebble-shelters":("cargo",RS,"if is_pebble(cell) || cell.kind == Material::Stardust as u8 || skating {","if cell.kind == Material::Stardust as u8 || skating {"),
"path-broken":("cargo",RS,"if is_pebble(cell) || cell.kind == Material::Stardust as u8 || skating {","if cell.kind == Material::Stone as u8 || cell.kind == Material::Stardust as u8 || skating {"),
"passing-melts":("cargo",RS,"is_hot(old[nidx].kind) && old[nidx].kind != Material::Meteor as u8","is_hot(old[nidx].kind)"),
"beside-spared":("cargo",RS,"(cracked.is_some() || !ice || next[nidx].flags & FLAG_SPLINTER != 0)","true"),
"strike-melts":("cargo",RS,"(cracked.is_some() || !ice || next[nidx].flags & FLAG_SPLINTER != 0)","(!ice || next[nidx].flags & FLAG_SPLINTER != 0)"),
"ghost-water":("cargo",RS,"(cracked.is_some() || !ice || next[nidx].flags & FLAG_SPLINTER != 0)","(cracked.is_some() || next[nidx].flags & FLAG_SPLINTER != 0)"),
"melts-flying":("cargo",RS,"(cracked.is_some() || !ice || next[nidx].flags & FLAG_SPLINTER != 0)","(cracked.is_some() || !ice)"),
"lights-fire":("cargo",RS,"            if cracked.is_some() && old[nidx].is_empty() {\n                continue;\n            }\n",""),
"freezes":("cargo",RS,"                    if cell.flags & FLAG_SPLINTER != 0 {\n                        continue;\n                    }\n",""),
"overwritten":("cargo",RS,"if target_next.kind == Material::Ice as u8 && target_next.flags & FLAG_SPLINTER != 0 {","if false {"),
"pinned":("cargo",RS,"next[idx].age = next[idx].age.max(SPLINTER_DRAGS);","next[idx].age = cell.age.max(SPLINTER_DRAGS);"),
"hangs":("cargo",RS,"if is_ice(above) && !ahead_open && !below.is_empty() {","if is_ice(above) && !ahead_open {"),
"slick-wood":("cargo",RS,"            next[idx].age = cell.age + SPLINTER_GRATES;\n",""),
"no-melt":("cargo",RS,"} else if settled && self.chance(SPLINTER_MELTS) {","} else if false && settled {"),
"floats":("cargo",RS,"if cell.age >= SPLINTER_SLOWS && is_water_like(below.kind) {","if false && is_water_like(below.kind) {"),
"no-slow":("cargo",RS,"        } else if cell.age < SPLINTER_DRAGS {\n            1","        } else if cell.age < SPLINTER_DRAGS {\n            2"),
"never-rests":("cargo",RS,"            if is_ice(below) && settled {\n                next[idx].flags &= !(FLAG_SPLINTER | FLAG_DRIFT_EAST);","            if is_ice(below) && settled {"),
"no-climb":("cargo",RS,"} else if open(0, -1) && cell.age < SPLINTER_CLIMBS {","} else if false {"),
"js-no-break":("parity",TS,"      this.breakIce(x, cracked, next);\n",""),
"js-roll-order":("parity",TS,"if (forks && ay < CRACK_SHALLOW && step > 4 && this.chance(CRACK_LOOSENS))","if (this.chance(CRACK_LOOSENS) && forks && ay < CRACK_SHALLOW && step > 4)"),
"js-turn":("parity",TS,"        ky = -Math.abs(ky);\n",""),
"js-over":("parity",TS,"    if (next[target] === MATERIAL.Ice && readU16(next, target + 6) & ICE_SPLINTER) return false;\n",""),
"js-buried":("parity",TS,"if (settled && this.chance(BURIED_SPLINTER_STAYS)) comesToRest();","if (this.chance(BURIED_SPLINTER_STAYS) && settled) comesToRest();"),
"js-grates":("parity",TS,"if (under !== MATERIAL.Ice && under !== MATERIAL.Empty) writeU16(next, idx + 2, age + SPLINTER_GRATES);",""),
"js-path":("parity",TS,"if (isPebble(next, at) || next[at] === MATERIAL.Stardust || skating) continue;","if (next[at] === MATERIAL.Stone || next[at] === MATERIAL.Stardust || skating) continue;"),
"js-heals":("parity",TS,"    if (flags & ICE_CRACKED && readU16(old, idx + 2) >= CRACK_HEALS)","    if (flags & ICE_CRACKED && readU16(old, idx + 2) > CRACK_HEALS)"),
"js-floor":("parity",TS,"const cx = Math.floor((px + 50) / 100);","const cx = Math.trunc(px / 100);"),
"dust-on-ice":("probe",L,"MATERIAL.Seed, MATERIAL.Glass","MATERIAL.Seed, MATERIAL.Ice, MATERIAL.Glass"),
"crack-faint":("probe",SH,"if (crack > 0) return mixRgb(out, WHITE, 0.96 * crack);","if (crack > 0) return mixRgb(out, WHITE, 0.2 * crack);"),
"crack-snaps":("probe",SH,"  return Math.min(1, (CRACK_HEALS - age) / CRACK_FADES);","  return 1;"),
"no-shade":("probe",SH,"out = mixRgb(out, CRACK_SHADE, 0.42);",""),
"glints-early":("probe",SH,"(flags & ICE_SPLINTER) !== 0 && age > SPLINTER_GOES;","(flags & ICE_SPLINTER) !== 0;"),
"no-streak":("probe",WK,"length = age < SPLINTER_SLOWS ? SKATE_TRAIL : age < SPLINTER_DRAGS ? 1 : age & 1;","length = 1;"),
"streak-ahead":("probe",WK,"backX = flags & CELL_FLAG.DriftEast ? -1 : 1;","backX = flags & CELL_FLAG.DriftEast ? 1 : -1;"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","ice","splinter","crack","rock","shower","pebble"]; cwd=d+"/sim"
    elif g=="parity":
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"landing on ice"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g=="parity" else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=5
bad=[(n,open(f'{R}/{S[n][1]}').read().count(S[n][2])) for n in names if open(f'{R}/{S[n][1]}').read().count(S[n][2])!=1]
if bad: sys.exit(f'patterns: {bad}')
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
