# Scratch: the three dusts, written into a copy of the app (.tmp/dust/mock) behind DUST.mode. python3 patch.py
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/dust/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/dust/dust.ts",D+"/app/src/rendering/landingDust.ts")
p=D+"/app/src/renderer.ts"; s=open(p).read()
def sub(a,b):
    global s; assert s.count(a)==1,a; s=s.replace(a,b)
sub('import { drawWake, leavesWake } from "./rendering/wakes";','import { drawWake, leavesWake } from "./rendering/wakes";\nimport { drawDust, noteLandings } from "./rendering/landingDust";')
sub("  layLight(castLight(cells, width, height), cells, width, time, base.data);\n","""  const field = castLight(cells, width, height);
  layLight(field, cells, width, time, base.data);
  noteLandings(cells, width, height, engine.tickCount());
  drawDust(cells, width, height, (x, y, color, opacity) => {
    if (x < 0 || y < 0 || x >= width || y >= height || cells[(y * width + x) * CELL_STRIDE] !== MATERIAL.Empty) return;
    const at = (y * width + x) * 4, alpha = Math.round(opacity * 255);
    if (alpha <= base.data[at + 3]) return;
    const lit = field ? field.light.map((l) => l[(y + 1) * field.stride + x + 1]) : [0, 0, 0];
    for (let j = 0; j < 3; j++) base.data[at + j] = Math.min(255, color[j] * (0.86 + lit[j] * 0.5) + lit[j] * 26);
    base.data[at + 3] = alpha;
  });
""")
open(p,"w").write(s); print("patched")
