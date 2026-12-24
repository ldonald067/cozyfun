# Scratch: writes the three samples into a copy of the app (.tmp/sandring/mock) behind RING.mode. python3 patch.py. Needs the engine as of c91ea03.
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/sandring/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/.tmp/sandring/base/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/sandring/sandring.ts",D+"/app/src/sandring.ts")
def edit(f,subs):
    f=f"{D}/app/src/{f}"; s=open(f).read()
    for a,b in subs: assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
    open(f,"w").write(s)
edit("engine.ts",[
("  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {\n","""  private kickSand(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    // Through the pebbles and dust the rocks before left lying: they are not the ground.
    let ground = y + 1;
    while (ground <= y + 3 && this.inBounds(x, ground) && (next[this.index(x, ground)] === MATERIAL.Stone || next[this.index(x, ground)] === MATERIAL.Stardust)) ground += 1;
    if (!this.inBounds(x, ground) || next[this.index(x, ground)] !== MATERIAL.Sand) return;
    const dig = DIG[RING.mode];
    const side = this.ticks % 2 === 0 ? 1 : -1;
    for (let i = 0; i < dig.length * 2 - 1; i += 1) {
      const dx = (i % 2 ? side : -side) * Math.ceil(i / 2);
      const off = Math.abs(dx);
      if (off === dig.length - 1 && this.chance(2)) continue;
      const cx = x + dx;
      let left = dig[off];
      for (let cy = ground - 3; cy <= ground + 4; cy += 1) {
        if (!this.inBounds(cx, cy)) continue;
        const at = this.index(cx, cy);
        const kind = next[at];
        if (kind !== MATERIAL.Sand) {
          if (left === dig[off] && (kind === MATERIAL.Empty || kind === MATERIAL.Fire || kind === MATERIAL.Spark || kind === MATERIAL.Stardust || kind === MATERIAL.Stone || kind === MATERIAL.Smoke)) continue;
          break;
        }
        if (readU16(next, at + 6) & CELL_FLAG.Frozen) break;
        if (readU16(next, at + 6) & CELL_FLAG.Windborne) continue;
        if (left === 0) {
          // The floor of the pit is what the heat reaches.
          if (off < 2 && (RING.mode > 3 ? !this.chance(4) : this.chance(METEOR_GLASSES_SAND + 1))) writeCellBytes(next, at, MATERIAL.Glass, next[at + 1]);
          break;
        }
        const away = dx === 0 ? (this.chance(2) ? 1 : -1) : Math.sign(dx);
        writeU16(next, at + 2, (this.rand() % START[RING.mode]) + (goesLow(RING.mode, off, (n) => this.chance(n)) ? LOW : 0));
        writeU16(next, at + 6, (readU16(next, at + 6) & ~CELL_FLAG.DriftEast) | CELL_FLAG.Windborne | (away > 0 ? CELL_FLAG.DriftEast : 0));
        left -= 1;
      }
    }
  }

  private flySand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    const flags = readU16(cell, 6);
    // Under other sand it waits its turn, or the bed fills with holes.
    if (y > 0 && next[this.index(x, y - 1)] === MATERIAL.Sand && next[this.index(x + (flags & CELL_FLAG.DriftEast ? 1 : -1), y)] !== MATERIAL.Empty && readU16(cell, 2) % LOW < 12) {
      const low = RING.mode > 3 && readU16(cell, 2) >= LOW ? LOW : 0;
      writeU16(next, idx + 2, low + (readU16(cell, 2) - low) % START[RING.mode] + (this.chance(6) ? 12 : 0));
      return true;
    }
    const moves = flight(RING.mode, readU16(cell, 2), flags & CELL_FLAG.DriftEast ? 1 : -1, this.ticks, (n) => this.chance(n));
    if (moves) {
      for (const [dx, dy] of moves) {
        if (!this.inBounds(x + dx, y + dy) || next[this.index(x + dx, y + dy)] !== MATERIAL.Empty) continue;
        if (this.move(idx, x + dx, y + dy, cell, old, next)) return true;
      }
      const falling = RING.mode !== 3 && isFalling(RING.mode, readU16(cell, 2));
      if (!falling) return true;
      // Down from the splash it skips on outward, once.
      const under = this.inBounds(x, y + 1) ? this.index(x, y + 1) : -1;
      if (RING.mode === 5 && readU16(cell, 2) < LOW && under >= 0 && next[under] !== MATERIAL.Empty && !(readU16(next, under + 6) & CELL_FLAG.Windborne) && !this.chance(4)) {
        writeU16(next, idx + 2, LOW + 4 + (this.rand() % 5));
        return true;
      }
    }
    writeU16(next, idx + 6, readU16(next, idx + 6) & ~(CELL_FLAG.Windborne | CELL_FLAG.DriftEast));
    return false;
  }

  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (RING.mode && readU16(cell, 6) & CELL_FLAG.Windborne && this.flySand(idx, x, y, cell, old, next)) return;
"""),
("      else if (old[nidx] === MATERIAL.Sand && this.chance(METEOR_GLASSES_SAND)) {","      else if (RING.mode && old[nidx] === MATERIAL.Sand) continue;\n      else if (old[nidx] === MATERIAL.Sand && this.chance(METEOR_GLASSES_SAND)) {"),
("        writeIgnitedCell(next, nidx, old[nidx], old[nidx + 1], 230, readU16(old, nidx + 6));\n      }\n    }\n  }\n\n  // A meteor occasionally","        writeIgnitedCell(next, nidx, old[nidx], old[nidx + 1], 230, readU16(old, nidx + 6));\n      }\n    }\n    if (RING.mode) this.kickSand(x, y, old, next);\n  }\n\n  // A meteor occasionally"),
])
edit("engine.ts",[
("    if (next[target] === MATERIAL.Meteor) return false;\n","    if (next[target] === MATERIAL.Meteor) return false;\n    if (RING.mode && next[target] === MATERIAL.Sand && old[target] !== MATERIAL.Sand) return false;\n    if (RING.mode && next[target] === MATERIAL.Sand && readU16(next, target + 6) & CELL_FLAG.Windborne) return false;\n"),
("      if (next[nidx] === MATERIAL.Meteor) continue; // The strike","      if (RING.mode && next[nidx] === MATERIAL.Sand && old[nidx] !== MATERIAL.Glass) continue;\n      if (next[nidx] === MATERIAL.Meteor) continue; // The strike"),
])
f=f"{D}/app/src/engine.ts"; s=open(f).read(); open(f,"w").write('import { DIG, LOW, RING, START, flight, goesLow, isFalling } from "./sandring";\n'+s)
f=f"{D}/app/src/rendering/landingDust.ts"; s=open(f).read(); a="const ground = kindAt" 
a="  MATERIAL.Wall, MATERIAL.Sand, MATERIAL.Soil"; assert s.count(a)==1; s=s.replace(a,"  MATERIAL.Wall, ...(NODUST ? [] : [MATERIAL.Sand]), MATERIAL.Soil"); open(f,"w").write('const NODUST = true;\n'+s)
print("patched")
