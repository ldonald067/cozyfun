# Break the light one way at a time; every one of these must be caught. python3 sab.py
import os,shutil,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R=os.path.realpath(os.path.join(os.path.dirname(__file__),"../..")); D=R+"/.tmp/light/sab"; CL="app/src/rendering/castLight.ts"
S={"never-drawn":("app/src/renderer.ts","  layLight(castLight(cells, width, height), cells, width, time, base.data);\n",""),
"through-walls":(CL,"    default:\n      return SOLID;","    default:\n      return AIR;"),
"never-fades":(CL,"[0.82, 0.96,","[0.82, 0.996,"),
"each-flame-alone":(CL,"const GATHER = 3;","const GATHER = 0;"),
"single-flames-bright":(CL,"const GATHER = 3;","const GATHER = 0;","const GAIN = 0.2 / 255;","const GAIN = 2 / 255;"),
"board-pulse":(CL,"      let amount = Math.min(MOST,","      let amount = (0.8 + 0.2 * Math.sin(time * 0.022)) * Math.min(MOST,"),
"no-fire":(CL,"    case MATERIAL.Fire:\n      return 0.9;","    case MATERIAL.Fire:\n      return 0;"),
"no-spark":(CL,"    case MATERIAL.Spark:\n      return 0.8;",""),
"no-rocket":(CL,"    case MATERIAL.Meteor:\n    case MATERIAL.Rocket:\n      return 1;","    case MATERIAL.Meteor:\n      return 1;"),
"no-meteor":(CL,"    case MATERIAL.Meteor:\n    case MATERIAL.Rocket:\n      return 1;","    case MATERIAL.Rocket:\n      return 1;"),
"no-ember":(CL,"return Math.min(0.5, energy / 320);","return 0;"),
"no-glass":(CL,"return 0.4 * (1 - age / GLASS_COOL);","return 0;"),
"no-stardust":(CL,"    case MATERIAL.Stardust:\n    case MATERIAL.Wellspring:\n      return 0.2;","    case MATERIAL.Wellspring:\n      return 0.2;"),
"no-spring":(CL,"    case MATERIAL.Stardust:\n    case MATERIAL.Wellspring:\n      return 0.2;","    case MATERIAL.Stardust:\n      return 0.2;"),
"no-moonwater":(CL,"return 0.035;","return 0;"),
"always-lit":(CL,"const strength = hasGlow(kind, flags, energy, age) ? burns(kind, energy, age) : 0;","const strength = Math.max(0, burns(kind, energy, age));"),
"wood-full":(CL,"    case MATERIAL.Wood:\n      return 0.55;","    case MATERIAL.Wood:\n      return 1;"),
"glints-stuck":(CL," + time * 0.0021",""," - time * 0.0013",""),
"off-centre":(CL,"i = at(left - GATHER, y)","i = at(left - GATHER, y) - 3"),
"over-lit":(CL,"const POWER = 1.45;","const POWER = 4;","const MOST = 0.82;","const MOST = 1;"),
"moonwater-lamp":(CL,"return 0.035;","return 0.3;"),
"moonwater-lights-itself":(CL,"if (kind === MATERIAL.Moonwater && red[i] <= blue[i]) continue;",""),
"lava-lights-itself":(CL,"    case MATERIAL.Lava:\n    case MATERIAL.Meteor:\n    case MATERIAL.Spark:\n    case MATERIAL.Ember:","    case MATERIAL.Meteor:\n    case MATERIAL.Spark:\n    case MATERIAL.Ember:"),
"stale-answer":(CL,"  if (!changed) return held;","  if (!changed || held) return held;"),
"never-goes-out":(CL,"if (right < 0) return (held = null);","if (right < 0) return held;"),
"no-glints":(CL,"if (ripple > 2.05 - most * 1.75)","if (ripple > 9)"),
"pond-lit-all-over":(CL,"if (ripple > 2.05 - most * 1.75)","if (ripple > -9)"),
"smoke-full":(CL,"    case MATERIAL.Smoke:\n      return 0.5;","    case MATERIAL.Smoke:\n      return 1;"),
"steam-full":(CL,"    case MATERIAL.Steam:\n      return 0.25;","    case MATERIAL.Steam:\n      return 1;"),
"ice-full":(CL,"    case MATERIAL.Ice:\n      return 0.4;","    case MATERIAL.Ice:\n      return 1;"),
"plants-full":(CL,"      return 0.7;","      return 1;"),
"short-reach":(CL,"const reach = Math.max(0,","const reach = Math.min(9,"),
"one-way":(CL,"      sweepUp(channel, solid, held);\n",""),
"air-painted":(CL,"    case MATERIAL.Empty:\n    case MATERIAL.Fire:\n    case MATERIAL.Lava:","    case MATERIAL.Fire:\n    case MATERIAL.Lava:"),
"dim":(CL,"const POWER = 1.45;","const POWER = 0.45;"),
"no-sinking":(CL,"[false, false, true]","[false, false]")}
def go(n):
    f,*ab=S[n]; d=f"{D}/{n}"; shutil.copytree(R+"/app/src",d+"/app/src"); p=f"{d}/{f}"; s=open(p).read()
    for a,b in zip(ab[::2],ab[1::2]): assert s.count(a)==1,(n,s.count(a)); s=s.replace(a,b)
    open(p,"w").write(s)
    r=subprocess.run(["node",R+"/.tmp/light/gate.mjs",d,n],capture_output=True,text=True); return r.stdout or n+": BROKE "+r.stderr[-300:]
shutil.rmtree(D,ignore_errors=True); names=[a for a in sys.argv[1:] if a!='-v'] or list(S)
with ThreadPoolExecutor(3) as x: out=list(x.map(go,names))
shutil.rmtree(D,ignore_errors=True)
for o in out: print("\n".join(l for l in o.strip().split("\n") if "CAUGHT" in l or "under" in l or "BROKE" in l or "light:" in l or "passes" in l or not l.startswith("   ") or "-v" in sys.argv)[:900])
print(sum("CAUGHT" in o for o in out),"of",len(out),"caught")
