import os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
R="."; S="app/src/rendering/shapeLanguage.ts"; K="app/src/rendering/wakes.ts"
J=[("none",S,"",""),
("star told by grain alone",S,"Math.sin(y * 0.9 + time * 0.0012 +","Math.sin(1.5 + 0 *"),
("fast twinkle",S,"y * 0.9 + time * 0.0012","y * 0.9 + time * 0.02"),
("no stars",S,"if (!alone && grain % 5 > 1) return out;","if (!alone) return out;"),
("no tail",K,"  if (kind === MATERIAL.Meteor) {\n","  if (kind === MATERIAL.Meteor) {\n    return;\n"),
("faint tail",K,"0.9 * (1 - from));\n    else if","0.25 * (1 - from));\n    else if"),
("ray flipped",K,"backX = -RAY_DIRS[variant][0];\n      backY = -RAY_DIRS[variant][1];","backX = RAY_DIRS[variant][0];\n      backY = RAY_DIRS[variant][1];"),
("no hot metal",S,"/ 75));","/ 75)) * 0;"),
("all hot metal",S,"/ 75));","/ 75)) * 0 + 1;"),
("streak over sparks",K,"if (SEE_PAST.has(there)) continue;\n    if (there","if (!SEE_PAST.has(there) && there"),
("star rays only, flipped",K,"      backX = -RAY_DIRS[variant][0];\n","      backX = (star ? 1 : -1) * RAY_DIRS[variant][0];\n"),
("violet dust",S,"DUST_DEEP: Rgb = [132, 58, 186];\nconst DUST_PALE: Rgb = [214, 120, 238];\nconst DUST_ROSE: Rgb = [240, 140, 222];","DUST_DEEP: Rgb = [92, 68, 190];\nconst DUST_PALE: Rgb = [178, 150, 250];\nconst DUST_ROSE: Rgb = [216, 142, 222];"),
("flight drifts",K,"STAR_RAY_FLIGHT = 10","STAR_RAY_FLIGHT = 9")]
def go(j):
    i,(n,f,a,b)=j; d=f"{R}/.tmp/cosmic/sab/{i}"; os.makedirs(d+"/app"); os.makedirs(d+"/sim/src")
    shutil.copytree(f"{R}/app/src",d+"/app/src"); shutil.copytree(f"{R}/scripts",d+"/scripts"); shutil.copy(f"{R}/sim/src/lib.rs",d+"/sim/src/lib.rs"); shutil.copy(f"{R}/package.json",d)
    for l in ("node_modules","app/node_modules"):
        if os.path.exists(f"{R}/{l}"): os.symlink(f"{R}/{l}",f"{d}/{l}")
    for l in ("tsconfig.json","app/tsconfig.json"):
        if os.path.exists(f"{R}/{l}"): shutil.copy(f"{R}/{l}",f"{d}/{l}")
    s=open(f"{d}/{f}").read()
    if a: assert s.count(a)==1,(n,s.count(a)); open(f"{d}/{f}","w").write(s.replace(a,b))
    r=subprocess.run(["node","scripts/renderer-probe.mjs","--quiet"],cwd=d,capture_output=True,text=True)
    return f"{'exit '+str(r.returncode):7} {n}: "+" || ".join(l.strip()[:120] for l in r.stderr.splitlines() if l.strip().startswith("- "))
with ThreadPoolExecutor(5) as p:
    for l in p.map(go,enumerate(J)): print(l,flush=True)
