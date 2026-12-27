# Writes the lava splash into app/src/engine.ts and materials.ts, once, from f181fe9. python3 build_js.py
F="app/src/engine.ts"; s=open(F).read()
def sub(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:100]); s=s.replace(a,b)
for a,b in (("throw_water","throw_splash"),("lift_water","lift_splash"),("raise_water","raise_splash"),("throwWater","throwSplash"),("liftWater","liftSplash"),("raiseWater","raiseSplash")): s=s.replace(a,b)
sub("WATER_AIRBORNE, WATER_BIG_SPLASH, WELLSPRING_TAUGHT }","AIRBORNE, BIG_SPLASH, LAVA_LUMP, WELLSPRING_TAUGHT }")
s=s.replace("WATER_AIRBORNE","AIRBORNE").replace("WATER_BIG_SPLASH","BIG_SPLASH")
sub("const SPLASH_PULL = 22;","const SPLASH_FALL = 11;")
sub("const SPRAY_RING = SPLASH_SHEETS.length;\n","""const SPRAY_RING = SPLASH_SHEETS.length;
const LAVA_CROWN = 4;
const LAVA_CROWN_FOOT: readonly number[] = [4, 6];
const LAVA_CROWN_TALL: readonly number[] = [27, 34];
const LAVA_CROWN_UP: readonly number[] = [100, 121];
const LAVA_CROWN_LEAN: readonly number[] = [41, 49];
const LAVA_BLOBS: readonly (readonly [number, number, number, number, number])[] = [
  [6, 208, 62, 10, 4], [-6, 222, 52, 10, 6], [8, 168, 98, 8, 7], [-8, 156, 106, 8, 5], [7, 240, 82, 20, 9], [-7, 214, 90, 20, 8]
];
const LAVA_BIG_BLOB = LAVA_CROWN + LAVA_BLOBS.length;
const LAVA_BIG_SIZE: readonly number[] = [20, 40];
const LAVA_BIG_UP: readonly number[] = [182, 207];
const LAVA_BIG_LATE: readonly number[] = [27, 30];
const LAVA_NECK: readonly number[] = [1, 9, 25];
const LAVA_NECK_TALL = 34;
const LAVA_FOOT = 30;
const LAVA_STRING_FOOT = 50;
const LAVA_FALL = 4;
const LAVA_BLOB_FALL = 6;
const LAVA_BOWL: readonly number[] = [11, 10, 9, 8, 7, 6, 4, 2];
const LAVA_BIG_BOWL: readonly number[] = [14, 13, 12, 11, 10, 9, 8, 6, 3];
const LUMP_HOLDS = 60;
const LUMP_VARIES = 8;
""")
# The strike
sub("  // Mirrors Universe::strike_pond: a rock strikes the pond at column x, at or near row y.\n  private strikePond(x: number, near: number, next: Uint8Array) {\n    const y = this.pondTop(x, near, next);\n    if (y < 0 || this.isSplashing(x, y) || this.pondTop(x - 2, y, next) < 0 || this.pondTop(x + 2, y, next) < 0) return;",
"  // Mirrors Universe::strike_pond: a rock strikes a pond, or a pool of lava, at column x, at or near row y.\n  private strikePond(x: number, near: number, lava: boolean, next: Uint8Array) {\n    const y = this.pondTop(x, near, lava, next);\n    if (y < 0 || this.isSplashing(x, y) || this.pondTop(x - 2, y, lava, next) < 0 || this.pondTop(x + 2, y, lava, next) < 0) return;")
sub("""    const waiting: Spray[] = [];
    for (let sheet = 0; sheet < SPRAY_RING; sheet += 1) {
""","""    let waiting: Spray[] = [];
    if (lava) {
      // A blob goes whole or not at all.
      waiting = allMolten(big).filter((spray) => {
        const part = Math.floor(spray.mark / (SPRAY_ROWS * SPRAY_TICKS)) - LAVA_CROWN;
        const foot = part >= 0 && part < LAVA_BLOBS.length ? LAVA_BLOBS[part][0] : spray.foot;
        return this.pondTop(x + foot, y, lava, next) >= 0;
      });
    }
    for (let sheet = 0; sheet < (lava ? 0 : SPRAY_RING); sheet += 1) {
""")
sub("if ((spray.foot !== 0 || way === 1) && this.pondTop(x + spray.foot, y, next) >= 0) waiting.push(spray);","if ((spray.foot !== 0 || way === 1) && this.pondTop(x + spray.foot, y, lava, next) >= 0) waiting.push(spray);")
sub("    waiting.sort((a, b) => b.up - a.up);\n","    if (!lava) waiting.sort((a, b) => b.up - a.up);\n")
sub("this.splashes.push({ x, y, beat: 0, big, sprung, waiting });","this.splashes.push({ x, y, beat: 0, lava, big, dug: 0, sprung, waiting });")
sub("""    return this.splashes.some((splash) => !splash.sprung && Math.abs(splash.x - x) <= SPLASH_CALMS);
  }
""","""    return this.splashes.some((splash) => !splash.lava && !splash.sprung && Math.abs(splash.x - x) <= SPLASH_CALMS);
  }

  // Mirrors Universe::is_heaving: whether column x is part of a pool of lava a rock has just struck.
  private isHeaving(x: number) {
    return this.splashes.some((splash) => splash.lava && Math.abs(splash.x - x) <= SPLASH_CALMS);
  }
""")
sub("""  private pondTop(x: number, near: number, cells: Uint8Array) {
    for (let y = near - 5; y <= near + 6; y += 1) if (this.stillWaterAt(x, y, cells)) return this.stillWaterAt(x, y + 1, cells) ? y : -1;
    return -1;
  }

  private stillWaterAt(x: number, y: number, cells: Uint8Array) {
    return this.inBounds(x, y) && waterLike(cells[this.index(x, y)]) && !isAirborne(cells, this.index(x, y));
  }
""","""  private pondTop(x: number, near: number, lava: boolean, cells: Uint8Array) {
    for (let y = near - 5; y <= near + 6; y += 1) if (this.stillAt(x, y, lava, cells)) return this.stillAt(x, y + 1, lava, cells) ? y : -1;
    return -1;
  }

  private stillWaterAt(x: number, y: number, cells: Uint8Array) {
    return this.stillAt(x, y, false, cells);
  }

  // Lava, or else water, that is not in the air.
  private stillAt(x: number, y: number, lava: boolean, cells: Uint8Array) {
    return this.inBounds(x, y) && isStill(cells, this.index(x, y), lava);
  }
""")
sub("if (age >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS) {","if (waterLike(next[idx]) && age >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS) {")
sub("""      if (isMote(next[idx]) && readU16(next, idx + 2) > 0 && waterLike(next[idx - row]) && !isAirborne(next, idx - row) && this.isCalmed((idx / CELL_STRIDE) % this.w)) this.swapCells(idx, idx - row, next);
""","""      if (readU16(next, idx + 2) === 0 || !(isMote(next[idx]) || isPebble(next, idx))) continue;
      const x = (idx / CELL_STRIDE) % this.w;
      if ((isMote(next[idx]) && isStill(next, idx - row, false) && this.isCalmed(x)) || (isStill(next, idx - row, true) && this.isHeaving(x))) this.swapCells(idx, idx - row, next);
""")
sub("this.splashes.filter((s) => !s.sprung && s.beat >= SPLASH_LEVELS)","this.splashes.filter((s) => !s.lava && !s.sprung && s.beat >= SPLASH_LEVELS)")
sub("    const { x, y, beat, big } = splash;","    const { x, y, beat, lava, big } = splash;")
sub("    let dug = beat * 11;\n","    let dug = lava ? splash.dug : beat * 11;\n")
sub("    if (row >= 0 && row < RING_LASTS.length) {","    if (!lava && row >= 0 && row < RING_LASTS.length) {")
sub("this.liftSplash(x, y, dug, cx, cy, mark,","this.liftSplash(x, y, SPLASH_BOWL, dug, cx, cy, mark,")
sub("""    const waiting: Spray[] = [];
    for (const spray of splash.waiting) {
      const t = beat - (spray.mark >= SPLASH_JET * SPRAY_ROWS * SPRAY_TICKS ? SPLASH_JET_LATE : 0);
      if (t > 0 && spray.up <= SPLASH_PULL * t) continue;""","""    const bowl = !lava ? SPLASH_BOWL : big ? LAVA_BIG_BOWL : LAVA_BOWL;
    const waiting: Spray[] = [];
    for (const spray of splash.waiting) {
      const t = beat - spray.late;
      if (t > 0 && spray.up <= 2 * spray.fall * t) continue;""")
sub("if (!this.liftSplash(x, y, dug, cx, y - up,","if (!this.liftSplash(x, y, bowl, dug, cx, y - up,")
sub("    splash.waiting = waiting;\n","    splash.waiting = waiting;\n    splash.dug = dug;\n")
sub("""  // Mirrors Universe::lift_splash: one cell of water out of the bowl round a strike, up into the air.
  private liftSplash(x: number, y: number, dug: number, toX""","""  // Mirrors Universe::lift_splash: one cell of water or lava out of the bowl round a strike, up into the air.
  private liftSplash(x: number, y: number, bowl: readonly number[], dug: number, toX""")
sub("""    for (let tries = 0; tries < 12; tries += 1) {
      const cx = x + bowlColumn(dug + tries);
      for (let cy = y - 2; cy < y + 8; cy += 1) {
        if (this.stillWaterAt(cx, cy, next) && this.stillWaterAt(cx, cy + 1, next)) {""","""    const lava = bowl !== SPLASH_BOWL;
    for (let tries = 0; tries < (lava ? 24 : 12); tries += 1) {
      const cx = x + bowlColumn(bowl, dug + tries);
      for (let cy = y - 2; cy < y + (lava ? 11 : 8); cy += 1) {
        if (this.stillAt(cx, cy, lava, next) && this.stillAt(cx, cy + 1, lava, next)) {""")
sub("  // Mirrors Universe::fly_spray: one cell of water on its way up or down.","  // Mirrors Universe::fly_spray: one cell of a splash on its way up or down.")
sub("""    this.swapCells(idx, to, next);
    if (lands) this.landWater(to, next);
  }
""","""    this.swapCells(idx, to, next);
    if (lands && next[to] === MATERIAL.Lava) this.landLava(to, next);
    else if (lands) this.landWater(to, next);
  }

  // Mirrors Universe::land_lava: in the pool it is lava again, and anywhere else a skin of rock closes over it.
  private landLava(idx: number, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    let y = Math.floor(idx / CELL_STRIDE / this.w);
    let rests = idx;
    for (;;) {
      y += 1;
      const at = this.inBounds(x, y) ? this.index(x, y) : -1;
      if (this.isOpen(x, y, next)) rests = at;
      else if (at >= 0 && isStill(next, at, true)) break;
      else if (at < 0 || !(liesLoose(next, at) || isAirborne(next, at) || next[at] === MATERIAL.Meteor)) {
        writeCellBytes(next, idx, MATERIAL.Stone, next[idx + 1], 0, 0, CELL_FLAG.Scorched);
        return;
      }
    }
    const part = Math.floor(readU16(next, idx + 2) / (SPRAY_ROWS * SPRAY_TICKS));
    writeU16(next, idx + 2, 0);
    const flags = readU16(next, idx + 6) & ~(AIRBORNE | BIG_SPLASH | CELL_FLAG.DriftEast);
    writeU16(next, idx + 6, flags | (part >= LAVA_CROWN && part < LAVA_BIG_BLOB ? LAVA_LUMP : 0));
    this.swapCells(idx, rests, next);
  }
""")
# Rules that read lava
sub("          if (kind !== MATERIAL.Moonwater && other === MATERIAL.Lava) {","          if (kind !== MATERIAL.Moonwater && other === MATERIAL.Lava && !isAirborne(old, nidx)) {")
sub("if (relights && (other === MATERIAL.Fire || other === MATERIAL.Lava || other === MATERIAL.Meteor) && next[idx] === MATERIAL.Ember) {","if (relights && isHot(old, nidx) && next[idx] === MATERIAL.Ember) {")
sub("""        const hotNeighbors = this.neighbors(x, y).filter((nidx) =>
          old[nidx] === MATERIAL.Fire || old[nidx] === MATERIAL.Lava || old[nidx] === MATERIAL.Meteor
        ).length;
""","""        const hotNeighbors = this.neighbors(x, y).filter((nidx) => isHot(old, nidx)).length;
""")
sub("HOT_MATERIALS.includes(other as (typeof HOT_MATERIALS)[number])","isHot(old, nidx)")
s=s.replace("HOT_MATERIALS.includes(old[nidx] as (typeof HOT_MATERIALS)[number])","isHot(old, nidx)")
sub("const HOT_MATERIALS = [MATERIAL.Fire, MATERIAL.Lava, MATERIAL.Meteor] as const;\n","")
sub("Sparks stay out of HOT_MATERIALS itself","Sparks stay out of isHot itself")
sub("  private lava(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {\n    if (this.ticks % 4 >= 2) return;\n","""  private lava(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // throwSplash moves what is in the air.
    if (this.ticks % 4 >= 2 || isAirborne(cell, 0) || isAirborne(next, idx)) return;
    if (readU16(cell, 6) & LAVA_LUMP && next[idx] === MATERIAL.Lava) {
      if (readU16(cell, 2) < LUMP_HOLDS + LUMP_VARIES * cell[1]) {
        this.move(idx, x, y + 1, cell, old, next);
        return;
      }
      writeU16(next, idx + 6, readU16(next, idx + 6) & ~LAVA_LUMP);
    }
""")
sub("if (waterLike(next[below])) this.strikePond(x, y + 1, next);","if (waterLike(next[below]) || next[below] === MATERIAL.Lava) this.strikePond(x, y + 1, next[below] === MATERIAL.Lava, next);")
sub("this.strikePond(rockX, y, next);","this.strikePond(rockX, y, false, next);")
sub("      // Water saved in the air is plain water: its splash was not saved. See lib.rs.","      // Water or lava saved in the air is only that: its splash was not saved. See lib.rs.")
# Shapes
sub("""type Splash = { x: number; y: number; beat: number; big: boolean; sprung: boolean; waiting: Spray[] };
type Spray = { mark: number; way: number; foot: number; up: number; out: number };
""","""type Splash = { x: number; y: number; beat: number; lava: boolean; big: boolean; dug: number; sprung: boolean; waiting: Spray[] };
type Spray = { mark: number; late: number; way: number; foot: number; rise: number; up: number; out: number; fall: number };
""")
sub("""    mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,
    way,
    foot: way * (foot + (big && sheet < SPLASH_JET ? 3 : 0)),
""","""    mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,
    late: sheet < SPLASH_JET ? 0 : SPLASH_JET_LATE,
    way,
    foot: way * (foot + (big && sheet < SPLASH_JET ? 3 : 0)),
    rise: 0,
""")
sub("""    out: Math.floor((leans * left * left) / (tall * tall)) + Math.floor((leans * ahead) / 16)
  };
}
""","""    out: Math.floor((leans * left * left) / (tall * tall)) + Math.floor((leans * ahead) / 16),
    fall: SPLASH_FALL
  };
}

// Mirrors Spray::molten: the same for lava.
function moltenSpray(part: number, row: number, big: boolean, way: number): Spray {
  const size = big ? 1 : 0;
  const mark = (part * SPRAY_ROWS + row) * SPRAY_TICKS;
  if (part < LAVA_CROWN) {
    const tall = LAVA_CROWN_TALL[size];
    const lean = LAVA_CROWN_LEAN[size];
    const left = tall - row;
    return {
      mark,
      late: 0,
      way,
      foot: way * (LAVA_CROWN_FOOT[size] + part),
      rise: 0,
      up: LAVA_FOOT + Math.trunc((LAVA_CROWN_UP[size] * left) / tall),
      out: 4 + Math.trunc((lean * (3 * left * left + left * tall)) / (4 * tall * tall)),
      fall: LAVA_FALL
    };
  }
  if (part < LAVA_BIG_BLOB) {
    const [foot, speed, leans, lump, late] = LAVA_BLOBS[part - LAVA_CROWN];
    const up = big ? Math.floor((speed * 59) / 50) : speed;
    const lean = big ? Math.floor((leans * 6) / 5) : leans;
    const blob = { mark, late, way, foot, rise: 0, up, out: lean, fall: LAVA_BLOB_FALL };
    const at = lumpCell(lump, row);
    if (at) return { ...blob, foot: foot + way * at[0], rise: -at[1] };
    const string = Math.floor(up / 15);
    const left = string - 1 - (row - lumpCells(lump));
    return { ...blob, up: LAVA_STRING_FOOT + Math.trunc(((up - LAVA_STRING_FOOT) * left) / string), out: Math.trunc((lean * left) / string) };
  }
  const up = LAVA_BIG_UP[size];
  const middle = { mark, late: LAVA_BIG_LATE[size], way, foot: 0, rise: 0, up, out: 0, fall: LAVA_FALL };
  if (part === LAVA_BIG_BLOB) {
    const [dx, dy] = lumpCell(LAVA_BIG_SIZE[size], row) ?? [0, 0];
    return { ...middle, foot: dx, rise: -dy };
  }
  return { ...middle, foot: way * (part - LAVA_BIG_BLOB - 1), up: up - Math.trunc((row * (up - LAVA_FOOT)) / LAVA_NECK_TALL) };
}

// Mirrors Spray::all_molten: all of a lava splash, in the order it is dug.
function allMolten(big: boolean) {
  const all: Spray[] = [];
  for (let blob = 0; blob < (big ? 6 : 4); blob += 1) {
    const [foot, speed, , lump] = LAVA_BLOBS[blob];
    const up = big ? Math.floor((speed * 59) / 50) : speed;
    for (let row = 0; row < lumpCells(lump) + Math.floor(up / 15) - 1; row += 1) all.push(moltenSpray(LAVA_CROWN + blob, row, big, Math.sign(foot)));
  }
  const tall = LAVA_CROWN_TALL[big ? 1 : 0];
  for (let row = 0; row < tall; row += 1) {
    for (let part = 0; part < LAVA_CROWN; part += 1) {
      if (part < LAVA_CROWN - 1 || row * 4 <= tall * 3) for (const way of [1, -1]) all.push(moltenSpray(part, row, big, way));
    }
  }
  for (let row = 0; row < lumpCells(LAVA_BIG_SIZE[big ? 1 : 0]); row += 1) all.push(moltenSpray(LAVA_BIG_BLOB, row, big, 1));
  for (let row = 1; row < LAVA_NECK_TALL; row += 1) {
    for (let column = 0; column < LAVA_NECK.length; column += 1) {
      for (const way of [1, -1]) if (row >= LAVA_NECK[column] && (column > 0 || way === 1)) all.push(moltenSpray(LAVA_BIG_BLOB + 1 + column, row, big, way));
    }
  }
  return all;
}

// Mirrors lump_cell: the cells of a round blob, a row at a time from the top left.
function lumpCell(size: number, nth: number): [number, number] | null {
  const odd = size % 4 === 2 ? 1 : 0;
  let left = nth;
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      if ((2 * dx + odd) ** 2 + (2 * dy + odd) ** 2 > size) continue;
      if (left === 0) return [dx, dy];
      left -= 1;
    }
  }
  return null;
}

function lumpCells(size: number) {
  let count = 0;
  while (lumpCell(size, count)) count += 1;
  return count;
}
""")
sub("  return newSpray(Math.floor(place / SPRAY_ROWS), place % SPRAY_ROWS, (flags & BIG_SPLASH) !== 0, flags & CELL_FLAG.DriftEast ? 1 : -1);","  const make = cells[at] === MATERIAL.Lava ? moltenSpray : newSpray;\n  return make(Math.floor(place / SPRAY_ROWS), place % SPRAY_ROWS, (flags & BIG_SPLASH) !== 0, flags & CELL_FLAG.DriftEast ? 1 : -1);")
sub("  return Math.floor((spray.up * t - (SPLASH_PULL * t * t) / 2 + 50) / 100);","  return Math.floor((spray.up * t - spray.fall * t * t + 50) / 100) + spray.rise;")
sub("""  return waterLike(cells[at]) && (readU16(cells, at + 6) & AIRBORNE) !== 0;
}
""","""  return (waterLike(cells[at]) || cells[at] === MATERIAL.Lava) && (readU16(cells, at + 6) & AIRBORNE) !== 0;
}

// Mirrors is_still in lib.rs.
function isStill(cells: Uint8Array, at: number, lava: boolean) {
  return (lava ? cells[at] === MATERIAL.Lava : waterLike(cells[at])) && !isAirborne(cells, at);
}

// Mirrors is_hot in lib.rs: lava in the air touches nothing.
function isHot(cells: Uint8Array, at: number) {
  return cells[at] === MATERIAL.Fire || (cells[at] === MATERIAL.Lava && !isAirborne(cells, at)) || cells[at] === MATERIAL.Meteor;
}
""")
sub("""function bowlColumn(dug: number) {
  let left = dug % SPLASH_BOWL.reduce((sum, reach) => sum + 2 * reach + 1, 0);
  for (const reach of SPLASH_BOWL) {""","""function bowlColumn(bowl: readonly number[], dug: number) {
  let left = dug % bowl.reduce((sum, reach) => sum + 2 * reach + 1, 0);
  for (const reach of bowl) {""")
sub("  return liesLoose(cells, idx) || waterLike(cells[idx]) || cells[idx] === MATERIAL.Meteor;","  return liesLoose(cells, idx) || waterLike(cells[idx]) || cells[idx] === MATERIAL.Lava || cells[idx] === MATERIAL.Meteor;")
sub("""      // Simmering water vents a wisp before reacting with neighbors, matching the Rust arm order.
""","""      if (kind === MATERIAL.Lava && isAirborne(old, idx)) continue; // In the air it touches nothing.
      // Simmering water vents a wisp before reacting with neighbors, matching the Rust arm order.
""")
open(F,"w").write(s)
M="app/src/materials.ts"; m=open(M).read()
a="""// On water and moonwater, a cell a meteor threw into the air, until it comes down (FLAG_AIRBORNE in lib.rs), and
// that a whole shower threw it (FLAG_BIG_SPLASH).
export const WATER_AIRBORNE = CELL_FLAG.Windborne;
export const WATER_BIG_SPLASH = CELL_FLAG.Bedded;
"""; assert m.count(a)==1
m=m.replace(a,"""// On water, moonwater and lava, a cell a meteor threw into the air, until it comes down (FLAG_AIRBORNE in lib.rs),
// and that a whole shower threw it (FLAG_BIG_SPLASH). On lava that is down, a blob that has not melted in yet
// (FLAG_LUMP).
export const AIRBORNE = CELL_FLAG.Windborne;
export const BIG_SPLASH = CELL_FLAG.Bedded;
export const LAVA_LUMP = CELL_FLAG.Bedded;
"""); open(M,"w").write(m)
R="app/src/rendering/shapeLanguage.ts"; r=open(R).read(); open(R,"w").write(r.replace("WATER_AIRBORNE","AIRBORNE").replace("WATER_BIG_SPLASH","BIG_SPLASH"))

# Second pass: see build_rs.py.
s=open(F).read()
sub("""    const ring: number[] = [];
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) {
      if (!isAirborne(next, idx)) continue;
""","""    const ring: number[] = [];
    this.flyLava(next);
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) {
      if (!waterLike(next[idx]) || !isAirborne(next, idx)) continue;
""")
sub("if (waterLike(next[idx]) && age >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS) {","if (age >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS) {")
sub("""    if (lands && next[to] === MATERIAL.Lava) this.landLava(to, next);
    else if (lands) this.landWater(to, next);
  }
""","""    if (lands) this.landWater(to, next);
  }

  // Mirrors Universe::fly_lava: all the lava in the air is lifted off the board, moved and set down again.
  private flyLava(next: Uint8Array) {
    const lifted: { idx: number; cell: Uint8Array }[] = [];
    for (let idx = next.length - CELL_STRIDE; idx >= 0; idx -= CELL_STRIDE) {
      if (next[idx] === MATERIAL.Lava && isAirborne(next, idx)) lifted.push({ idx, cell: next.slice(idx, idx + CELL_STRIDE) });
    }
    for (const { idx } of lifted) next.fill(0, idx, idx + CELL_STRIDE);
    for (const { idx, cell } of lifted) {
      const x = (idx / CELL_STRIDE) % this.w;
      const y = Math.floor(idx / CELL_STRIDE / this.w);
      const t = readU16(cell, 2) % SPRAY_TICKS;
      const spray = sprayOf(cell, 0);
      const foot = spray.foot + sprayOut(spray, t);
      let from: Splash | null = null;
      for (const splash of this.splashes) {
        if (!splash.lava || splash.beat !== t + spray.late) continue;
        if (!from || Math.abs(splash.x + foot - x) < Math.abs(from.x + foot - x)) from = splash;
      }
      const dx = from ? from.x + foot - x : 0;
      const dy = from ? from.y - sprayUp(spray, t) - y : 0;
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      let to = this.hasRoom(x, y, idx, next) ? idx : -1;
      let lands = !from || t >= SPRAY_TICKS - 2;
      for (let step = 1; step <= steps; step += 1) {
        const nx = x + Math.floor((2 * dx * step + steps) / (2 * steps));
        const ny = y + Math.floor((2 * dy * step + steps) / (2 * steps));
        const at = this.inBounds(nx, ny) ? this.index(nx, ny) : -1;
        if (this.hasRoom(nx, ny, idx, next)) to = at;
        else if (at < 0 || !(isAirborne(next, at) || next[at] === MATERIAL.Meteor || (liesLoose(next, at) && (dy < 0 || !isPebble(next, at))))) {
          lands = true;
          break;
        }
      }
      // Another cell of the splash can be where it was already. See fly_lava.
      if (to < 0) to = lifted.find((left) => next[left.idx] === MATERIAL.Empty)?.idx ?? idx;
      if (isMote(next[to])) next.copyWithin(idx, to, to + CELL_STRIDE);
      next.set(cell, to);
      if (lands) this.landLava(to, next);
    }
  }

  // Mirrors Universe::has_room: whether thrown lava can be set down in a cell.
  private hasRoom(x: number, y: number, from: number, next: Uint8Array) {
    const kind = this.kindOrWall(x, y, next);
    return this.isOpen(x, y, next) || kind === MATERIAL.Fire || kind === MATERIAL.Spark || (isMote(kind) && next[from] === MATERIAL.Empty);
  }
""")
open(F,"w").write(s)

s=open(F).read()
sub("""      if (t > 0 && spray.up <= 2 * spray.fall * t) continue; // It would be coming down by now.
      const up = sprayUp(spray, Math.max(0, t));
      const cx = x + spray.foot + sprayOut(spray, Math.max(0, t));
      if (up < 1 ||""","""      if (t >= 1 && spray.up <= 2 * spray.fall * t) continue; // It would be coming down by now.
      const up = sprayUp(spray, t);
      const cx = x + spray.foot + sprayOut(spray, t);
      if (t < 1 || up < 1 ||""")
open(F,"w").write(s)

s=open(F).read()
sub("""      // Another cell of the splash can be where it was already. See fly_lava.
      if (to < 0) to = lifted.find((left) => next[left.idx] === MATERIAL.Empty)?.idx ?? idx;
""","""      // Another cell of the splash can be there already, and where it was: the nearest place they left. See fly_lava.
      if (to < 0) {
        const far = (at: number) => Math.abs(((at / CELL_STRIDE) % this.w) - x) + Math.abs(Math.floor(at / CELL_STRIDE / this.w) - y);
        for (const left of lifted) if (next[left.idx] === MATERIAL.Empty && (to < 0 || far(left.idx) < far(to))) to = left.idx;
        if (to < 0) to = idx;
      }
""")
sub("""    const part = Math.floor(readU16(next, idx + 2) / (SPRAY_ROWS * SPRAY_TICKS));
    writeU16(next, idx + 2, 0);
    const flags = readU16(next, idx + 6) & ~(AIRBORNE | BIG_SPLASH | CELL_FLAG.DriftEast);
    writeU16(next, idx + 6, flags | (part >= LAVA_CROWN && part < LAVA_BIG_BLOB ? LAVA_LUMP : 0));
""","""    const place = Math.floor(readU16(next, idx + 2) / SPRAY_TICKS);
    writeU16(next, idx + 2, 0);
    const flags = readU16(next, idx + 6) & ~(AIRBORNE | BIG_SPLASH | CELL_FLAG.DriftEast);
    // The head of a blob, not its string, which would stand on end.
    const blob = LAVA_BLOBS[Math.floor(place / SPRAY_ROWS) - LAVA_CROWN];
    writeU16(next, idx + 6, flags | (blob && lumpCell(blob[3], place % SPRAY_ROWS) ? LAVA_LUMP : 0));
""")
open(F,"w").write(s)

s=open(F).read()
sub("const LAVA_FALL = 4;\n","const LAVA_STRAYS: readonly number[] = [LAVA_CROWN + 2, LAVA_CROWN + 3];\nconst LAVA_KEEPS = 2;\nconst LAVA_FALL = 4;\n")
sub("lava: boolean; big: boolean; dug: number;","lava: boolean; reach: readonly number[]; big: boolean; dug: number;")
sub("    this.splashes.push({ x, y, beat: 0, lava, big, dug: 0, sprung, waiting });","""    const reach = [-1, 1].map((way) => {
      let off = 1;
      while (off < SPLASH_CALMS && this.pondTop(x + way * off, y, lava, next) >= 0) off += 1;
      return off - 1;
    });
    const splash: Splash = { x, y, beat: 0, lava, reach, big, dug: 0, sprung, waiting: [] };
    splash.waiting = waiting.map((spray) => fit(splash, spray));
    this.splashes.push(splash);""")
sub("""      const foot = spray.foot + sprayOut(spray, t);
      let from: Splash | null = null;
      for (const splash of this.splashes) {
        if (!splash.lava || splash.beat !== t + spray.late) continue;
        if (!from || Math.abs(splash.x + foot - x) < Math.abs(from.x + foot - x)) from = splash;
      }
      const dx = from ? from.x + foot - x : 0;
      const dy = from ? from.y - sprayUp(spray, t) - y : 0;
""","""      let from: { dx: number; dy: number } | null = null;
      for (const splash of this.splashes) {
        if (!splash.lava || splash.beat !== t + spray.late) continue;
        const dx = splash.x + spray.foot + sprayOut(fit(splash, spray), t) - x;
        if (!from || Math.abs(dx) < Math.abs(from.dx)) from = { dx, dy: splash.y - sprayUp(spray, t) - y };
      }
      const { dx, dy } = from ?? { dx: 0, dy: 0 };
""")
sub("""// Mirrors Spray::all_molten""","""// Mirrors Splash::fit: a cell of lava, leaning out only as far as its pool goes.
function fit(splash: Splash, spray: Spray): Spray {
  const part = Math.floor(spray.mark / (SPRAY_ROWS * SPRAY_TICKS));
  if (!splash.lava || LAVA_STRAYS.includes(part)) return spray;
  const tip = moltenSpray(part, 0, splash.big, spray.way);
  const lands = Math.trunc((tip.out * Math.trunc(tip.up / tip.fall)) / 100);
  const room = Math.max(0, splash.reach[spray.way > 0 ? 1 : 0] - Math.abs(tip.foot) - LAVA_KEEPS);
  return lands > room ? { ...spray, out: Math.trunc((spray.out * room) / lands) } : spray;
}

// Mirrors Spray::all_molten""")
open(F,"w").write(s)

s=open(F).read()
sub("""      if ((isMote(next[idx]) && isStill(next, idx - row, false) && this.isCalmed(x)) || (isStill(next, idx - row, true) && this.isHeaving(x))) this.swapCells(idx, idx - row, next);
""","""      const lone = isMote(next[idx]) || this.isLone(idx, next);
      if ((isMote(next[idx]) && isStill(next, idx - row, false) && this.isCalmed(x)) || (lone && isStill(next, idx - row, true) && this.isHeaving(x))) this.swapCells(idx, idx - row, next);
""")
sub("""  // Mirrors Universe::is_heaving""","""  // Mirrors Universe::is_lone: whether a stone has no more than one other beside it.
  private isLone(idx: number, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    return this.neighbors(x, Math.floor(idx / CELL_STRIDE / this.w)).filter((nidx) => next[nidx] === MATERIAL.Stone).length < 2;
  }

  // Mirrors Universe::is_heaving""")
sub("""      let from: { dx: number; dy: number } | null = null;
""","""      let from: { splash: Splash; dx: number; dy: number } | null = null;
""")
sub("from = { dx, dy: splash.y - sprayUp(spray, t) - y };","from = { splash, dx, dy: splash.y - sprayUp(spray, t) - y };")
sub("      if (lands) this.landLava(to, next);","      if (lands) this.landLava(to, from?.splash ?? null, next);")
sub("  // Mirrors Universe::land_lava: in the pool it is lava again, and anywhere else a skin of rock closes over it.\n  private landLava(idx: number, next: Uint8Array) {","  // Mirrors Universe::land_lava: in the pool it is lava again, and anywhere else a skin of rock closes over it.\n  private landLava(idx: number, from: Splash | null, next: Uint8Array) {")
sub("      else if (at >= 0 && isStill(next, at, true)) break;","      else if ((at >= 0 && isStill(next, at, true)) || (from && holds(from, x, y))) break;")
sub("""// Mirrors Splash::fit""","""// Mirrors Splash::holds: whether a cell is in the pool, between its banks and no higher than it stood.
function holds(splash: Splash, x: number, y: number) {
  return y >= splash.y && x - splash.x >= -splash.reach[0] && x - splash.x <= splash.reach[1];
}

// Mirrors Splash::fit""")
open(F,"w").write(s)

s=open(F).read()
sub("const LAVA_KEEPS = 2;\n","const LAVA_KEEPS = 2;\nconst LAVA_EDGE = 9;\n")
sub("""    this.swapCells(idx, rests, next);
""","""    this.swapCells(idx, rests, next);
    if (!from) return;
    // At the edge of the pool it lies no higher than the pool stood. See land_lava.
    let cx = x;
    let cy = Math.floor(rests / CELL_STRIDE / this.w);
    const way = Math.sign(from.x - x);
    const reach = from.reach[way < 0 ? 1 : 0];
    while (cy < from.y && Math.abs(cx - from.x) > reach - LAVA_EDGE && cx !== from.x) {
      cx += way;
      cy = this.lowestOpen(cx, from.y, next);
    }
    if (this.isOpen(cx, cy, next)) this.swapCells(rests, this.index(cx, cy), next);
""")
open(F,"w").write(s)

s=open(F).read()
sub("const LAVA_EDGE = 9;\n","const LAVA_HEAP = 4;\nconst LAVA_EDGE = 9;\nconst LAVA_GAP = 3;\n")
sub("""      let off = 1;
      while (off < SPLASH_CALMS && this.pondTop(x + way * off, y, lava, next) >= 0) off += 1;
      return off - 1;
""","""      let far = 0;
      for (let off = 1; off < SPLASH_CALMS; off += 1) if (off - far <= LAVA_GAP && this.pondTop(x + way * off, y, lava, next) >= 0) far = off;
      return far;
""")
a=s.index("    // At the edge of the pool it lies no higher than the pool stood. See land_lava."); b=s.index("this.swapCells(rests, this.index(cx, cy), next);\n",a)+len("this.swapCells(rests, this.index(cx, cy), next);\n")
s=s[:a]+"""    // It heaps up only so high: then it goes to the nearest column with room, or the lowest. See land_lava.
    const above = (cx: number, cy: number) => from.y - heap(from, cx) - cy;
    const best = { over: above(x, Math.floor(rests / CELL_STRIDE / this.w)), at: rests };
    if (best.over <= 0) return;
    for (let off = 1; off < from.reach[0] + from.reach[1] + 1; off += 1) {
      for (const cx of [x + off, x - off]) {
        const cy = this.lowestOpen(cx, from.y, next);
        if (best.over > 0 && holds(from, cx, from.y) && this.isOpen(cx, cy, next) && above(cx, cy) < best.over) {
          best.over = above(cx, cy);
          best.at = this.index(cx, cy);
        }
      }
    }
    this.swapCells(rests, best.at, next);
"""+s[b:]
sub("""// Mirrors Splash::fit""","""// Mirrors Splash::heap: how high the lava may heap up in a column, over where the pool stood.
function heap(splash: Splash, x: number) {
  const off = x - splash.x;
  return off - LAVA_EDGE < -splash.reach[0] || off + LAVA_EDGE > splash.reach[1] ? 0 : LAVA_HEAP;
}

// Mirrors Splash::fit""")
open(F,"w").write(s)
