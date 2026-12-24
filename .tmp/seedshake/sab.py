# Break the ink one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/seedshake/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/shapeLanguage.ts"
S={
"never-dries":("cargo",RS,"next[idx].flags |= FLAG_HUSK,","{}"),
"dries-alive":("cargo",RS,"Some(crown) if husk || is_spent(old[crown])","Some(_crown) if true"),
"orphan-stays":("cargo",RS,"                let crown = cells[at];\n","                let mut crown = cells[at]; if cells[idx].flags & FLAG_HUSK != 0 { crown = cells[idx]; crown.flags |= FLAG_ROOTED; }\n") if False else ("cargo",RS,"if cell.flags & FLAG_ROOTED == 0 && (husk || is_spent(cell)) {","if cell.flags & FLAG_ROOTED == 0 && !husk && is_spent(cell) {"),
"no-drink":("cargo",RS,"let nidx = self.drinks_for(nidx, old, next);",""),
"wide-drink":("cargo",RS,"if crown % self.width as usize == idx % self.width as usize\n                    && next","if next"),
"keeps-husk":("cargo",RS,"            shed = true;\n","            next[at] = old[at];\n"),
"blocks-buds":("cargo",RS,"shape.contains(&(dx, dy)) && {\n                let petal = cells[self.idx((x + dx) as u32, (y + dy) as u32)];\n                petal.kind == Material::Flower as u8 && petal.variant == variant && petal.flags & FLAG_HUSK == 0\n","shape.contains(&(dx, dy)) && {\n                let petal = cells[self.idx((x + dx) as u32, (y + dy) as u32)];\n                petal.kind == Material::Flower as u8 && petal.variant == variant\n"),
"no-fling":("cargo",RS,"                    self.shake_seed_head((x, top), (fx, fy), flower.variant, old, next);\n",""),
"inside-out":("cargo",RS,"[..SEED_HEADS[species]].iter().rev() {","[..SEED_HEADS[species]].iter() {"),
"flies-in":("cargo",RS,"let east = if cx >= x { FLAG_DRIFT_EAST }","let east = if cx < x { FLAG_DRIFT_EAST }"),
"one-kind":("cargo",RS,"next[at] = Cell::new(Material::Seed as u8, variant, SET_SEED_ENERGY);","next[at] = Cell::new(Material::Seed as u8, 0, SET_SEED_ENERGY);"),
"loses-moon":("cargo",RS,"next[at].flags = (old[at].flags & FLAG_COSMIC) | FLAG_WINDBORNE","next[at].flags = FLAG_WINDBORNE"),
"frozen-flung":("cargo",RS,"if old[at].flags & FLAG_FROZEN != 0 || self.chance(stops)","if self.chance(stops)"),
"no-shelter":("cargo",RS,"            if !reached && self.is_sheltered(x, top, cx, cy, old) {\n                return;\n            }\n",""),
"no-husk":("cargo",RS,"                    husks -= 1;\n","                    husks -= 1; next[face] = Cell::empty();\n"),
"too-much-husk":("cargo",RS,"                    husks -= 1;\n",""),
"no-climb":("cargo",RS,"return [(away, if self.chance(3) { 0 } else { -1 }), (away, 0), (0, -1)];\n        }\n        if cell.age < SEED_ARCS","return [(away, 0), (away, 0), (0, 1)];\n        }\n        if cell.age < SEED_ARCS"),
"never-lands":("cargo",RS,"        next[idx].flags &= !FLAG_FLUNG;\n",""),
"sits-in-leaves":("cargo",RS,"        next[idx].flags &= !FLAG_FLUNG;\n","        next[idx].flags &= !(FLAG_FLUNG | FLAG_WINDBORNE);\n"),
"husk-puffs":("cargo",RS,"            && cell.flags & FLAG_HUSK == 0\n",""),
"husk-pollinated":("cargo",RS,"                    || flower.flags & FLAG_HUSK != 0\n",""),
"scrap-pollinates":("cargo",RS,"if cell.age > POLLINATE_AGE && !scrap {","if cell.age > POLLINATE_AGE {"),
"js-no-fling":("parity",TS,"          this.shakeSeedHead(x, top, fx, fy, old[idx + 1], old, next);\n",""),
"js-roll-order":("parity",TS,"if (husks === 0 || !this.inBounds(hx + sx, hy + sy) || this.chance(3)) continue;","if (this.chance(3) || husks === 0 || !this.inBounds(hx + sx, hy + sy)) continue;"),
"js-stops":("parity",TS,"SEED_STOPS - Math.floor(Math.abs(cx - x) / SEED_STOPS_FADE)","SEED_STOPS"),
"js-shelter":("parity",TS,"      if (!reached && this.isSheltered(x, top, cx, cy, old)) return;\n",""),
"js-frozen":("parity",TS,"      if (readU16(old, at + 6) & CELL_FLAG.Frozen || this.chance(stops)) return;","      if (this.chance(stops)) return;"),
"js-lands":("parity",TS,"writeU16(next, idx + 6, readU16(next, idx + 6) & ~CELL_FLAG.Bedded);","writeU16(next, idx + 6, readU16(next, idx + 6) & ~SEED_FLYING);"),
"js-drinks":("parity",TS,"const fed = this.drinksFor(nidx, old, next);","const fed = nidx;"),
"js-shed":("parity",TS," && !this.shedSeedHead(x, y, cell[1], old, next)) {",") {"),
"js-heads":("parity",TS,"[6, 6, 6, 11, 6, 12, 5, 6]","[6, 6, 6, 11, 6, 12, 5, 5]"),
"js-moon":("parity",TS,"SET_SEED_ENERGY, 0, (readU16(old, at + 6) & CELL_FLAG.Cosmic) | SEED_FLYING | east","SET_SEED_ENERGY, 0, SEED_FLYING | east"),
"ringed":("probe",L,"& (CELL_FLAG.Rooted | FLOWER_HUSK))) petal = base","& CELL_FLAG.Rooted)) petal = base"),
"still-petals":("probe",L,"  } else if (husk) {","  } else if (false) {"),
"dark-seeds":("probe",L,"out = mixRgb(body, mark, 0.85);","out = mixRgb(out, [9, 14, 20], 0.85);"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","seed_head","dries","does_not_dry","flung","flings","no_seed","dry_head","spent_flower"]; cwd=d+"/sim"
    elif g=="parity":
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"go to seed"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g=="parity" else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=4
bad=[(n,open(f'{R}/{S[n][1]}').read().count(S[n][2])) for n in names if open(f'{R}/{S[n][1]}').read().count(S[n][2])!=1]
if bad: sys.exit(f'patterns: {bad}')
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
