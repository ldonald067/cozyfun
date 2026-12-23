# Break the ink one way at a time; every one must be caught. python3 sab.py [names]
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/pond/sab"; os.makedirs(D,exist_ok=True)
RS="sim/src/lib.rs"; TS="app/src/engine.ts"; L="app/src/rendering/shapeLanguage.ts"
S={ # name: (gate, file, old, new)
"no-ink":("cargo",RS,"        self.sink_ink(&mut next);\n",""),
"free-ink":("cargo",RS,"                cells[idx].energy -= passed + 1;","                cells[idx].energy -= passed;"),
"dup-ink":("cargo",RS,"                    cells[idx].energy -= passed;\n",""),
"grain-pays-nothing":("cargo",RS,"                            next[idx].energy -= ink;\n",""),
"grain-gives-all":("cargo",RS,"        ink.min(energy)\n","        ink.max(energy)\n"),
"never-sinks":("cargo",RS,"const INK_POOLS: u16 = 30;","const INK_POOLS: u16 = 124;"),
"unmarked":("cargo",RS,"next[nidx].flags = FLAG_COSMIC | FLAG_INK;","next[nidx].flags = FLAG_COSMIC;"),
"never-pools":("cargo",RS,"} else if sinking && self.chance(INK_STOPS) {","} else if sinking && self.chance(0) {"),
"ink-goes-up":("cargo",RS,"                    (0, 1)\n                }\n            } else {","                    (0, -1)\n                }\n            } else {"),
"overfull":("cargo",RS,".min(INK_HOLDS - held)",".min(INK_HOLDS)"),
"rock-gives-ink":("cargo",RS,"cell.flags & !FLAG_INK;","cell.flags;"),
"mark-ignored":("cargo",RS," && cell.flags & FLAG_INK != 0 {"," {"),
"edge-crawls":("cargo",RS,"sinking && self.chance(INK_STOPS) {","sinking && inside && self.chance(INK_STOPS) {"),
"rolls-anyway":("cargo",RS,"        for idx in inked {\n","        self.rand();\n        for idx in inked {\n"),
"js-rock-ink":("parity",TS," & ~MOONWATER_INK);\n              writeCellBytes(next, idx, MATERIAL.Sand",");\n              writeCellBytes(next, idx, MATERIAL.Sand"),
"js-edge":("parity",TS,"sinking && this.chance(INK_STOPS)","sinking && to >= 0 && this.chance(INK_STOPS)"),
"js-mark":("parity",TS," && readU16(bytes, idx + 6) & MOONWATER_INK ?"," ?"),
"js-no-ink":("parity",TS,"    this.sinkInk(next);\n",""),
"js-order":("parity",TS,"    this.sinkInk(next);\n    this.shareHeat(next);\n","    this.shareHeat(next);\n    this.sinkInk(next);\n"),
"js-extra-roll":("parity",TS,"        const way = this.chance(2) ? 1 : -1;\n        const level = this.chance(2);","        const level = this.chance(2);\n        const way = this.chance(2) ? 1 : -1;"),
"js-trail":("parity",TS,"const INK_TRAIL = 2;","const INK_TRAIL = 3;"),
"js-curl":("parity",TS,"const INK_CURL = 18;","const INK_CURL = 19;"),
"js-holds":("parity",TS,"INK_HOLDS - held","256 - held"),
"js-forty":("parity",TS,"Math.floor(x / 40)","Math.floor(x / 50)"),
"js-block":("parity",TS,"Math.floor(this.ticks / 64)","Math.floor(this.ticks / 65)"),
"js-grain":("parity",TS,"          if (ink) writeU16(next, idx + 4, grain - ink);\n",""),
"js-painted":("parity",TS,"MOONWATER_CHARGED + held + passed","readU16(next, to + 4) + passed"),
"js-flag":("parity",TS,"MOONWATER_CHARGED + passed, 0, CELL_FLAG.Cosmic | MOONWATER_INK)","MOONWATER_CHARGED + passed, 0, MOONWATER_INK)"),
"flat-violet":("probe",L,"INK && energy > MOONWATER_CHARGED) out","INK && energy > 999) out"),
"depth-restarts":("probe",L,"    if (above !== MATERIAL.Water && above !== MATERIAL.Moonwater) break;","    if (above !== cells[(y * width + x) * 8]) break;"),
"renderer-parted":("probe",L,"export const MOONWATER_CHARGED = 130;","export const MOONWATER_CHARGED = 140;"),
}
def run(job):
    w,n=job; g,f,a,b=S[n]; d=f"{D}/w{w}"
    for sub in ("sim/src","app/src","scripts"): shutil.rmtree(f"{d}/{sub}",ignore_errors=True); shutil.copytree(f"{R}/{sub}",f"{d}/{sub}")
    for one in ("sim/Cargo.toml","sim/Cargo.lock","package.json"):
        if os.path.exists(f"{R}/{one}"): shutil.copy(f"{R}/{one}",f"{d}/{one}")
    for link in ("node_modules","app/node_modules","app/public","docs"):
        if os.path.exists(f"{R}/{link}") and not os.path.exists(f"{d}/{link}"): os.symlink(f"{R}/{link}",f"{d}/{link}")
    s=open(f"{d}/{f}").read(); assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    if g=="cargo": c=["cargo","test","--","ink","grain_of","a_wisp","stardust_charges","moonwater_with","ink_on","moonwater_that"]; cwd=d+"/sim"
    elif g=="parity":
        c=["node",f"{d}/scripts/smoke-parity.mjs"]; cwd=d
    else: c=["node",d+"/scripts/renderer-probe.mjs","--quiet"]; cwd=d
    o=subprocess.run(c,capture_output=True,text=True,cwd=cwd,env={**os.environ,"PARITY_ONLY":"ink sinks"}); t=o.stdout+o.stderr
    why=[l.strip()[:170] for l in t.split("\n") if re.search(r"panicked|Error:|^  - |^test .*FAILED|error\[|seed \d|does it|DIVERGE|diverge|vacu",l,re.I)][:3]
    return n,(("divergence" in t) if g=="parity" else o.returncode!=0 and ("FAILED" in t)),why
names=sys.argv[1:] or list(S); W=4
def lane(w): return [run((w,n)) for n in names[w::W]]
with ThreadPoolExecutor(W) as x: got=[r for l in x.map(lane,range(W)) for r in l]
for n,c,why in sorted(got,key=lambda r:names.index(r[0])): print("CAUGHT" if c else "MISSED",n,"|"," / ".join(why))
print(sum(c for _,c,_ in got),"of",len(got),"caught")
