# Break each half of the shower rule in a copy of the sim and run the shower tests. python3 .tmp/shower/sab.py
import os, re, shutil, subprocess
from concurrent.futures import ThreadPoolExecutor
R="."; T=f"{R}/.tmp/shower/sab"; shutil.rmtree(T,ignore_errors=True)
guard=re.search(r"        if target_next\.kind == Material::Meteor as u8 \{\n            return false;\n        \}\n",open(f"{R}/sim/src/lib.rs").read()).group(0)
J=[("none","",""),
("no wait over a spark","if under == Material::Spark as u8 || under == Material::Meteor as u8 {","if under == Material::Meteor as u8 {"),
("no wait over a rock","if under == Material::Spark as u8 || under == Material::Meteor as u8 {","if under == Material::Spark as u8 {"),
("movers erase rocks",guard,""),
("a landing strikes the rocks beside it","            if next[nidx].kind == Material::Meteor as u8 {\n                continue;\n            }\n","")]
def go(j):
    i,(n,a,b)=j; d=f"{T}/{i}"; shutil.copytree(f"{R}/sim",d,ignore=shutil.ignore_patterns("target")); p=f"{d}/src/lib.rs"; s=open(p).read()
    if a: assert s.count(a)==1,(n,s.count(a)); open(p,"w").write(s.replace(a,b))
    r=subprocess.run(["cargo","test","--release","--","shower_comes_down","erases_a_falling_rock","spares_the_rocks"],cwd=d,capture_output=True,text=True); o=r.stdout+r.stderr
    return f"{n}: exit {r.returncode} | "+" | ".join(l.strip()[:110] for l in o.splitlines() if "erased" in l or "should reach" in l or "none hangs" in l or l.startswith("error"))
with ThreadPoolExecutor(3) as p:
    for l in p.map(go,enumerate(J)): print(l,flush=True)
