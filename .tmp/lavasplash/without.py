# Scratch: thin.mjs on the engine with one rule changed. python3 without.py <name> ...
import os,re,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../.."))
V={"as-is":[],
"no-cup-rule":[(" && !(isBlob(spray) && spray.way < 0 && spray.root > -LAVA_KEEPS)","")],
"no-size-drop":[("if (splash.size >= LAVA_ROCK && goes","if (false && goes")],
"tries-12":[("const LAVA_TRIES = 48;","const LAVA_TRIES = 12;")],
"tries-24":[("const LAVA_TRIES = 48;","const LAVA_TRIES = 24;")],
"string-4":[("const LAVA_THIN_STRING = 6;","const LAVA_THIN_STRING = 4;")],
"string-0":[("const LAVA_THIN_STRING = 6;","const LAVA_THIN_STRING = 0;")]}
def run(n):
    d=f"{R}/.tmp/lavasplash/var/{n}"; shutil.rmtree(d,ignore_errors=True); shutil.copytree(f"{R}/app/src",f"{d}/app/src"); F=d+"/app/src/engine.ts"; s=open(F).read()
    for a,b in V[n]: assert s.count(a)==1,(n,s.count(a)); s=s.replace(a,b)
    open(F,"w").write(s); o=""
    for brush in ("1","4"): o+=subprocess.run(["node",R+"/.tmp/lavasplash/thin.mjs",brush,"1,2,3,4,6,10",sys.argv[1],"1"],capture_output=True,text=True,env={**os.environ,"THIN_ROOT":d,"THIN_TAG":n}).stdout
    return n,o
with ThreadPoolExecutor(5) as x: got=list(x.map(run,sys.argv[2:] or V))
base=got[0][1].split("\n")
for n,o in got:
    if n=="as-is": continue
    print("==",n)
    for a,b in zip(base,o.split("\n")):
        A,B=a.split(" | "),b.split(" | "); diff=[f"{p.split(':')[-1].strip()}  ->  {q.split(':')[-1].strip()}" for p,q in zip(A,B) if p!=q]
        if diff: print("  ",a[:14],"; ".join(diff))
