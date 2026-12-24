# Scratch: writes the three samples into a copy of the app (.tmp/seedshake/mock) behind SEEDS.mode. python3 patch.py. Needs the engine as of f93ab77.
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/seedshake/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/seedshake/seedshake.ts",D+"/app/src/seedshake.ts")
def edit(f,ps):
    p=f"{D}/app/src/{f}"; s=open(p).read()
    for a,b in ps: assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
    open(p,"w").write(s)
edit("engine.ts",[
("        if (old[idx] !== MATERIAL.Flower || next[idx] !== MATERIAL.Flower || flags & (CELL_FLAG.Rooted | CELL_FLAG.Frozen)) continue;\n",
 """        if (SEEDS.mode && old[idx] === MATERIAL.Flower && next[idx] === MATERIAL.Flower && flags & CELL_FLAG.Rooted && !(flags & CELL_FLAG.Frozen)) {
          this.shakeHead(x, top, fx, fy, old, next);
          continue;
        }
        if (old[idx] !== MATERIAL.Flower || next[idx] !== MATERIAL.Flower || flags & (CELL_FLAG.Rooted | CELL_FLAG.Frozen)) continue;
        if (SEEDS.mode && this.inSeedHead(fx, fy, old)) continue;
"""),
("  // Mirrors Universe::is_sheltered.\n","""  // Seeds leave a dry head from the outside in, so nothing is left hanging.
  private shakeHead(x: number, top: number, cx: number, cy: number, old: Uint8Array, next: Uint8Array) {
    const crown = this.index(cx, cy), variant = old[crown + 1], shape = BLOOM_SHAPES[variant & 7];
    const drift = cx >= x ? CELL_FLAG.DriftEast : 0, stop = Math.max(2, SEEDS.stop - Math.floor(Math.abs(cx - x) / SEEDS.fade));
    let seen = false;
    for (let i = HEAD_KEEPS[variant & 7] - 1; i >= 0; i--) {
      const fx = cx + shape[i][0], fy = cy + shape[i][1];
      if (!this.inBounds(fx, fy)) continue;
      const at = this.index(fx, fy);
      if (!dryPetal(old, at) || old[at + 1] !== variant || next[at] !== MATERIAL.Flower) continue;
      if (!seen && this.isSheltered(x, top, cx, cy, old)) return;
      seen = true;
      if (this.chance(stop)) return;
      let left = SEEDS.chaff;
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0]]) {
        if (!left || !this.inBounds(fx + dx, fy + dy) || this.chance(3)) continue;
        const f = this.index(fx + dx, fy + dy);
        if (old[f] !== MATERIAL.Empty || next[f] !== MATERIAL.Empty) continue;
        writeCellBytes(next, f, MATERIAL.Pollen, variant, 150, 0, CELL_FLAG.Windborne | CELL_FLAG.Scorched | drift);
        left--;
      }
      writeCellBytes(next, at, MATERIAL.Seed, variant, SET_SEED_ENERGY, 0, (readU16(old, crown + 6) & CELL_FLAG.Cosmic) | CELL_FLAG.Windborne | CELL_FLAG.Bedded | drift);
    }
  }

  // A dried petal beside its own crown: part of the seed head.
  private inSeedHead(x: number, y: number, cells: Uint8Array) {
    const at = this.index(x, y);
    if (!dryPetal(cells, at)) return false;
    return BLOOM_SHAPES[cells[at + 1] & 7].some(([dx, dy], i) => {
      if (i >= HEAD_KEEPS[cells[at + 1] & 7] || !this.inBounds(x - dx, y - dy)) return false;
      const crown = this.index(x - dx, y - dy);
      return cells[crown] === MATERIAL.Flower && Boolean(readU16(cells, crown + 6) & CELL_FLAG.Rooted) && cells[crown + 1] === cells[at + 1];
    });
  }

  // Mirrors Universe::is_sheltered.
"""),
("      return cells[petal] === MATERIAL.Flower && cells[petal + 1] === variant;\n","      return cells[petal] === MATERIAL.Flower && cells[petal + 1] === variant && !(SEEDS.mode && this.inSeedHead(x + dx, y + dy, cells));\n"),
("      if (cells[petal] === MATERIAL.Flower && cells[petal + 1] === variant) return true;\n","      if (cells[petal] === MATERIAL.Flower && cells[petal + 1] === variant && !(SEEDS.mode && dryPetal(cells, petal))) return true;\n"),
("energy < POLLEN_RESERVE && this.chance(SPENT_PETAL_FALLS)) {","energy < POLLEN_RESERVE && !(SEEDS.mode && this.inSeedHead(x, y, old)) && this.chance(SPENT_PETAL_FALLS)) {"),
("// Mirrors stops_gust in lib.rs.\n","""function dryPetal(cells: Uint8Array, at: number) {
  return cells[at] === MATERIAL.Flower && !(readU16(cells, at + 6) & CELL_FLAG.Rooted) && readU16(cells, at + 2) > PETAL_SHED_AGE && readU16(cells, at + 4) < POLLEN_RESERVE;
}

// Mirrors stops_gust in lib.rs.
"""),
("    if (readU16(cell, 6) & CELL_FLAG.Windborne && !(readU16(next, idx + 6) & CELL_FLAG.Frozen)) {\n",
 """    if (readU16(cell, 6) & CELL_FLAG.Windborne && readU16(cell, 6) & CELL_FLAG.Bedded) {
      const go = flight(SEEDS.mode, readU16(cell, 2), readU16(cell, 6) & CELL_FLAG.DriftEast ? 1 : -1, this.ticks, (n) => this.chance(n));
      const under = this.inBounds(x, y + 1) ? old[this.index(x, y + 1)] : MATERIAL.Wall, clear = under === MATERIAL.Empty || isGas(under) || under === MATERIAL.Pollen;
      if (go && (clear || readU16(cell, 2) < 8 || isPlant(under))) {
        for (const [dx, dy] of go) if (this.glideInto(idx, x + dx, y + dy, cell, old, next)) return;
        if (!go.length || clear) return;
      }
      writeU16(next, idx + 6, readU16(next, idx + 6) & ~(CELL_FLAG.Windborne | CELL_FLAG.DriftEast | CELL_FLAG.Bedded));
      return;
    }
    if (readU16(cell, 6) & CELL_FLAG.Windborne && !(readU16(next, idx + 6) & CELL_FLAG.Frozen)) {
"""),
("    if (flags & CELL_FLAG.Windborne && readU16(cell, 2) <","""    if (flags & CELL_FLAG.Windborne && flags & CELL_FLAG.Scorched) {
      const go = flight(SEEDS.mode === 3 ? 1 : SEEDS.mode, readU16(cell, 2) + (cell[1] & 3), flags & CELL_FLAG.DriftEast ? 1 : -1, this.ticks, (n) => this.chance(n));
      for (const [dx, dy] of go ?? []) if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
      return;
    }
    if (flags & CELL_FLAG.Windborne && readU16(cell, 2) <"""),
])
s=open(f"{D}/app/src/engine.ts").read(); open(f"{D}/app/src/engine.ts","w").write('import { SEEDS, HEAD_KEEPS, flight } from "./seedshake";\n'+s)
# In the air a seed shows its lit side, so it can be followed against the night; on fluff it shows the fluff.
edit("rendering/shapeLanguage.ts",[("  if (localY === 3 && below === MATERIAL.Seed) out = mixRgb(out, [24, 16, 12], 0.18);\n  if (edge)","""  if (flags & CELL_FLAG.Windborne && flags & CELL_FLAG.Bedded) return SEEDS.mode === 3 ? mixRgb([232, 228, 214], mark, (hash & 3) * 0.1) : mixRgb(body, mark, 0.85);
  if (localY === 3 && below === MATERIAL.Seed) out = mixRgb(out, [24, 16, 12], 0.18);
  if (edge)"""),
("  } else {\n    const crown = crownOf(cells, width, height, x, y, variant);\n","""  } else if (SEEDS.mode && age > PETAL_SHED_AGE && energy < POLLEN_RESERVE && ringOf(cells, width, height, x, y, variant)) {
    const at = ringOf(cells, width, height, x, y, variant)!;
    out = mixRgb(seedHeadColour(variant, x, y, hash), at.dx < 0 || !kindAt(cells, width, height, x, y - 1) ? [236, 220, 168] : BLACK, at.dx < 0 || !kindAt(cells, width, height, x, y - 1) ? 0.16 : at.dx > 0 ? 0.3 : 0.12);
    return out;
  } else {
    const crown = crownOf(cells, width, height, x, y, variant);
"""),
("  if (petal >= 0) return overlay(headRing(","""  if (SEEDS.mode && petal >= 0 && readU16(cells, petal + 2) > PETAL_SHED_AGE && readU16(cells, petal + 4) < POLLEN_RESERVE) {
    const at = petal / CELL_STRIDE;
    if (ringOf(cells, width, height, at % width, Math.floor(at / width), cells[petal + 1])) return CLEAR_AIR;
  }
  if (petal >= 0) return overlay(headRing("""),
("function flowerColor({ variant, age, energy, flags, time, cells, width, height, x, y }: ShapeContext) {\n","""function ringOf(cells: Uint8Array, width: number, height: number, x: number, y: number, variant: number) {
  for (const [dx, dy] of BLOOM_SHAPES[variant & 7].slice(0, HEAD_KEEPS[variant & 7])) {
    const cx = x - dx, cy = y - dy, base = (cy * width + cx) * CELL_STRIDE;
    if (cx < 0 || cy < 0 || cx >= width || cy >= height || cells[base] !== MATERIAL.Flower || cells[base + 1] !== variant || !(readU16(cells, base + 6) & CELL_FLAG.Rooted)) continue;
    return { dx, dy };
  }
  return null;
}

function flowerColor({ variant, age, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
"""),
("  if (context.flags & POLLEN_PETAL) return shedPetalColor(context);\n","""  if (context.flags & CELL_FLAG.Scorched && context.flags & CELL_FLAG.Windborne) return mixRgb([9, 14, 20], mixRgb(SEED_HEAD_STRAW, SEED_HEAD_HUSK, (hashCell(context.x, context.y, context.variant) & 3) * 0.12), 0.5 + 0.5 * Math.max(0, 1 - context.age / 110));
  if (context.flags & POLLEN_PETAL) return shedPetalColor(context);
""")])
f=f"{D}/app/src/rendering/shapeLanguage.ts"; s=open(f).read(); open(f,"w").write(('' if 'BLOOM_SHAPES,' in s or 'BLOOM_SHAPES }' in s else 'import { BLOOM_SHAPES } from "../engine";\n')+'import { SEEDS, HEAD_KEEPS } from "../seedshake";\n'+s)
print("patched")
