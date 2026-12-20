import { compileApp } from "./compile-app.mjs";

export const MATERIAL_SHOWCASE_QA_LABEL = "material-identity-showcase";
export const MATERIAL_SHOWCASE_TITLE = "Material Identity Showcase";

// The script below runs inside the page, where it cannot import anything. It used to carry
// hand-typed copies of MATERIAL and CELL_FLAG for that reason, and a copy with a wrong value
// sets a bit that means nothing — every exhibit carrying it is reviewed as something else.
// The builder runs in Node, though, so it writes the real tables into the text it generates.
// The mushroom designs are written in the same way, straight from the engine, so the exhibit
// below has no copy of them to keep in step (the bloom heads further down do, and needed a
// check to catch it going stale).
let sourceTables;
export function showcaseTables() {
  if (!sourceTables) {
    const app = compileApp("showcase-cjs", ["materials.ts", "engine.ts"]);
    const { MATERIAL, CELL_FLAG, MUSHROOM_FRUIT, MUSHROOM_BASE } = app.load("materials");
    const { MUSHROOM_SHAPES } = app.load("engine");
    sourceTables = { MATERIAL, CELL_FLAG, MUSHROOM_FRUIT, MUSHROOM_BASE, MUSHROOM_SHAPES };
  }
  return sourceTables;
}

export function materialShowcaseScript() {
  const { MATERIAL, CELL_FLAG, MUSHROOM_FRUIT, MUSHROOM_BASE, MUSHROOM_SHAPES } = showcaseTables();
  return `(() => {
    const width = 220;
    const height = 140;
    const stride = 8;
    const material = ${JSON.stringify(MATERIAL)};
    const flag = ${JSON.stringify(CELL_FLAG)};
    const mushroomShapes = ${JSON.stringify(MUSHROOM_SHAPES)};
    const mushroomFlag = ${JSON.stringify({ fruit: MUSHROOM_FRUIT, base: MUSHROOM_BASE })};
    const cells = new Uint8Array(width * height * stride);
    const writeU16 = (offset, value) => {
      cells[offset] = value & 255;
      cells[offset + 1] = (value >> 8) & 255;
    };
    const setCell = (x, y, kind, energy = 0, age = 0, flags = 0, variant = 0) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const offset = (y * width + x) * stride;
      cells[offset] = kind;
      cells[offset + 1] = variant & 7;
      writeU16(offset + 2, age);
      writeU16(offset + 4, energy);
      writeU16(offset + 6, flags);
    };
    const line = (x1, x2, y, kind, energy = 0, age = 0, flags = 0) => {
      for (let x = x1; x <= x2; x++) setCell(x, y, kind, energy, age, flags, x + y);
    };
    const rect = (x1, x2, y1, y2, kind, energy = 0, age = 0, flags = 0) => {
      for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) setCell(x, y, kind, energy, age, flags, x * 3 + y);
    };

    // Basin: oil should visibly sit over water instead of mixing like another liquid.
    line(22, 66, 104, material.Wall);
    line(22, 66, 87, material.Wall);
    for (let y = 88; y <= 103; y++) {
      setCell(22, y, material.Wall, 0, 0, y);
      setCell(66, y, material.Wall, 0, 0, y);
    }
    rect(28, 60, 96, 103, material.Water, 80, 24);
    // The right half carries stardust's sheen (the cosmic flag on oil), walled off so the sheen,
    // which spreads cell to cell through a slick, cannot creep into the plain half before the
    // shutter. Plain beside sheened is the comparison a player makes.
    // Two thick: liquids side-hop two cells and jump a one-cell wall.
    for (let y = 88; y <= 95; y++) { setCell(44, y, material.Wall, 0, 0, y); setCell(45, y, material.Wall, 0, 0, y); }
    rect(30, 43, 90, 95, material.Oil, 70, 28);
    line(34, 43, 89, material.Oil, 90, 44);
    rect(46, 58, 90, 95, material.Oil, 70, 28, flag.Cosmic);
    line(46, 53, 89, material.Oil, 90, 44, flag.Cosmic);

    // Sand states: loose pile, wet clump, dried edge, and scorched/frozen variants.
    for (let x = 72; x <= 106; x++) {
      const heightOffset = Math.max(0, Math.floor((x - 72) / 5) - Math.floor((x - 91) / 6));
      for (let y = 104 - heightOffset; y <= 108; y++) setCell(x, y, material.Sand, 0, 42, 0, x + y);
    }
    rect(84, 101, 96, 102, material.Sand, 92, 36, flag.Wet);
    line(86, 98, 95, material.Water, 70, 18);
    rect(104, 112, 99, 105, material.Sand, 0, 80, flag.Scorched);
    rect(74, 82, 94, 101, material.Sand, 70, 34, flag.Frozen);

    // Stone and wall thermal states on a wall shelf (stone stands would fall now).
    line(116, 154, 107, material.Wall);
    rect(119, 127, 96, 106, material.Stone, 80, 52, flag.Wet);
    rect(130, 138, 94, 106, material.Stone, 72, 64, flag.Frozen | flag.Wet);
    rect(141, 151, 97, 106, material.Stone, 30, 90, flag.Scorched);
    rect(154, 166, 91, 106, material.Wall, 70, 44, flag.Wet);
    rect(168, 179, 92, 106, material.Wall, 28, 76, flag.Scorched);
    // A frost-stressed wall carrying near-crumble melt heat: it should read as cracked.
    rect(154, 166, 77, 89, material.Wall, 145, 60, flag.Frozen);
    for (const [x, y] of [[121, 93], [123, 92], [133, 91], [157, 90], [170, 90]]) setCell(x, y, material.Ice, 90, 28);
    for (const [x, y] of [[145, 93], [146, 92], [147, 93]]) setCell(x, y, material.Fire, 230, 14);
    for (const [x, y] of [[161, 89], [162, 89]]) setCell(x, y, material.Stardust, 180, 20);

    // Wood and living states: wet wood, charred wood, moss carpet, fungus role colors, seeds, flowers.
    line(43, 82, 76, material.Wood, 30, 48);
    line(43, 57, 74, material.Wood, 96, 40, flag.Wet);
    line(60, 74, 73, material.Wood, 18, 84, flag.Scorched);
    rect(46, 63, 65, 72, material.Moss, 160, 88, flag.Wet);
    rect(64, 75, 63, 70, material.Fungus, 96, 96, flag.Wet);
    rect(76, 82, 58, 64, material.Fungus, 130, 116, flag.Wet | flag.Cosmic);
    line(77, 81, 57, material.Moonwater, 140, 22, flag.Cosmic);
    for (const [x, y] of [[75, 57], [78, 55], [81, 56]]) setCell(x, y, material.Stardust, 190, 18, 0, x);
    line(80, 84, 65, material.Oil, 70, 20);
    for (const [x, y] of [[73, 59], [74, 58]]) setCell(x, y, material.Fire, 220, 12);
    for (const [x, y] of [[51, 61], [53, 60], [70, 59], [72, 60]]) setCell(x, y, material.Seed, 120, 24, flag.Wet | flag.Rooted, x);
    // A lilac bloom showing the head's state cues: one flank smothered by oil, the other
    // lit cosmic by moonwater. This used to be six loose rooted crowns at six variants,
    // which now reads as six separate half-open buds in six different hues.
    // On a stalk with a wall foot, and every petal at one of the tulip's own offsets: a bloom
    // stands on its stalk and a petal hangs from its crown, so a crown on nothing falls while
    // the page runs, and so does a petal off its shape. This one had both, and two petals
    // under the crown at (+-1, +1) where no tulip grows any.
    setCell(88, 57, material.Flower, 100, 48, flag.Rooted, 4);
    for (const [dx, dy] of [[0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]]) {
      setCell(88 + dx, 57 + dy, material.Flower, 95, 44, 0, 4);
    }
    for (let y = 58; y <= 60; y++) setCell(88, y, material.Stem, 20, 50, 0, 4);
    setCell(88, 61, material.Wall);
    setCell(90, 57, material.Oil, 70, 20);
    setCell(90, 58, material.Oil, 70, 20);
    setCell(87, 54, material.Moonwater, 140, 22, flag.Cosmic);
    setCell(88, 55, material.Flower, 95, 44, flag.Cosmic, 4);
    for (const [x, y] of [[85, 53], [89, 52], [92, 54]]) setCell(x, y, material.Pollen, 150, 24, 0, x);
    // Petals the tulip shed, beside its pollen: a shed petal is pollen with the rooted bit
    // (POLLEN_PETAL) and its flower's variant, and must read as a petal, not as a puff.
    for (const [x, y] of [[86, 51], [91, 52], [93, 53]]) setCell(x, y, material.Pollen, 150, 24, flag.Rooted, 4);

    // Cosmic and heat/cold readable outcomes.
    rect(104, 118, 63, 69, material.Moonwater, 130, 24, flag.Cosmic);
    for (const [x, y] of [[99, 62], [101, 63], [120, 62], [122, 63]]) setCell(x, y, material.Stardust, 190, 18, 0, x);
    setCell(126, 59, material.Meteor, 255, 6, 0, 2);
    setCell(127, 60, material.Moonwater, 140, 22, flag.Cosmic, 4);
    setCell(132, 61, material.Water, 80, 12);
    setCell(134, 61, material.Steam, 220, 18);
    setCell(135, 62, material.Stone, 0, 80, flag.Scorched);
    setCell(135, 63, material.Wall, 0, 20);
    setCell(136, 60, material.Meteor, 255, 6, 0, 3);
    rect(139, 151, 65, 72, material.Lava, 250, 18);
    line(140, 150, 63, material.Steam, 130, 18);
    setCell(152, 66, material.Water, 80, 16);
    setCell(153, 65, material.Steam, 220, 18);
    setCell(154, 66, material.Stone, 0, 80, flag.Scorched);
    setCell(154, 67, material.Wall, 0, 20);
    rect(160, 174, 62, 71, material.Ice, 90, 24);

    // Heat family lineup: airy fire, crusted lava and a glowing ember bed, side by side.
    //
    // THREE materials, not four, and the meteor below is deliberately not one of them. A
    // meteor is the only material in the roster with NO RESTING STATE: update_meteor tries
    // to fall, and the tick it cannot, it converts itself to stone or stardust and rings
    // itself with fire. So it either drops out of frame or detonates in the middle of the
    // exhibit — putting it on a pedestal to hold it still would have set the lineup alight.
    // This board caught it wherever it had fallen to, nine rows below where it was painted,
    // while the comment claimed a four-way comparison; that hole is exactly why the meteor
    // reading 53 redmean from fire went unnoticed for so long. The pair that matters is gated
    // in npm run renderer:probe instead, where a falling cell can be held still because the
    // renderer is a pure function and nothing has to tick.
    line(26, 62, 32, material.Wall, 0, 40);
    rect(27, 33, 27, 31, material.Fire, 230, 6);
    rect(39, 49, 28, 31, material.Lava, 250, 20);
    line(54, 61, 31, material.Ember, 220, 20);
    // Caught in passing, not posed — see above. It is here so the board still exhibits
    // every material, and it now falls wearing the cold core rather than fire's own colour.
    setCell(67, 23, material.Meteor, 255, 4, 0, 2);

    // Ember arc: hot embers on a burning log end, cooled char, and a quenched wet char row.
    line(60, 66, 76, material.Ember, 220, 20);
    line(68, 74, 76, material.Ember, 0, 200);
    line(76, 80, 76, material.Ember, 0, 220, flag.Wet);
    setCell(59, 75, material.Fire, 220, 10);

    // Smoke: dry vapor rising off open flame (generated-only), above the heat lineup.
    for (const [x, y] of [[28, 24], [30, 23], [31, 25], [29, 22]]) setCell(x, y, material.Smoke, 80, 40, 0, x);

    // Freeze-thaw weathering: frost-stressed wall with visible stress cracks beside ice and fire.
    rect(24, 32, 62, 71, material.Wall, 170, 80, flag.Frozen);
    for (const [x, y] of [[22, 63], [22, 66], [22, 69]]) setCell(x, y, material.Ice, 90, 28);
    for (const [x, y] of [[34, 68], [34, 69]]) setCell(x, y, material.Fire, 230, 10);

    // Grown plants: all eight bloom silhouettes, in the exact cell layout the sim produces —
    // a head is a crown with its shape's petals opened above it, on a stalk leafed at every
    // third segment. One specimen cannot show that shape AND hue are both chosen per plant, so the
    // row is the only place a reviewer can check that a lavender is not a daisy.
    // These offsets mirror BLOOM_SHAPES in sim/src/lib.rs. This is the THIRD copy of that
    // table -- sim, engine, and here -- and a comment asking for it to be kept in step is
    // not a check: it went stale the first time the shapes changed, and the showcase quietly
    // exhibited heads the sim could no longer grow. npm run renderer:probe now parses all
    // three and fails when they disagree, so this block is generated-from-truth rather than
    // remembered.
    const BLOOM_SHAPES = [
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[0,-3],[-1,-2],[1,-2],[0,-4],[-1,-3],[1,-3],[-2,-2],[2,-2],[0,-5],[-1,-4],[1,-4],[-2,-3],[2,-3],[0,-6],[-1,-5],[1,-5],[-2,-4],[2,-4],[-3,-3],[3,-3],[0,-7],[-1,-6],[1,-6],[-2,-5],[2,-5],[-3,-4],[3,-4],[0,-8],[-1,-7],[1,-7],[-2,-6],[2,-6],[-3,-5],[3,-5],[-4,-4],[4,-4],[-1,-8],[1,-8],[-2,-7],[2,-7],[-3,-6],[3,-6],[-4,-5],[4,-5],[-1,-9],[-2,-8],[1,-9],[2,-8],[-3,-7],[3,-7],[-4,-6],[4,-6],[-5,-5],[5,-5],[-3,-8],[3,-8],[-4,-7],[4,-7],[-3,-9],[-4,-8],[3,-9],[4,-8],[-5,-7],[5,-7]], // 0 cornflower
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[-2,0],[2,0],[0,-3],[-1,-2],[1,-2],[-2,-1],[2,-1],[-3,0],[3,0],[0,-4],[-1,-3],[1,-3],[-2,-2],[2,-2],[-3,-1],[3,-1],[0,-5],[-1,-4],[1,-4],[-2,-3],[2,-3],[-3,-2],[3,-2],[-4,-1],[4,-1],[-1,-5],[1,-5],[-2,-4],[2,-4],[-3,-3],[3,-3],[-4,-2],[4,-2],[-3,-4],[3,-4],[-4,-3],[4,-3],[-5,-2],[5,-2],[-4,-4],[4,-4],[-5,-3],[5,-3],[-4,-5],[-5,-4],[4,-5],[5,-4],[-6,-3],[6,-3],[-5,-5],[-6,-4],[5,-5],[6,-4],[-5,-6],[-6,-5],[5,-6],[6,-5],[-6,-6],[6,-6]], // 1 poppy
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[0,-3],[-1,-2],[1,-2],[0,-4],[-1,-3],[1,-3],[0,-5],[-1,-4],[1,-4],[-2,-3],[2,-3],[0,-6],[-1,-5],[1,-5],[-2,-4],[2,-4],[-3,-3],[3,-3],[0,-7],[-1,-6],[1,-6],[-2,-5],[2,-5],[-3,-4],[3,-4],[-4,-3],[-3,-2],[4,-3],[3,-2],[0,-8],[-1,-7],[1,-7],[-3,-5],[3,-5],[-4,-4],[4,-4],[-4,-2],[4,-2],[-1,-8],[1,-8],[-3,-6],[-4,-5],[3,-6],[4,-5],[-5,-4],[5,-4],[-5,-2],[-4,-1],[5,-2],[4,-1],[-4,-6],[4,-6],[-6,-4],[6,-4],[-4,-7],[-5,-6],[4,-7],[5,-6]], // 2 daisy
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[0,-3],[-1,-2],[1,-2],[-2,-1],[2,-1],[0,-4],[-1,-3],[1,-3],[-2,-2],[2,-2],[-3,-1],[3,-1],[0,-5],[-1,-4],[1,-4],[-2,-3],[2,-3],[-3,-2],[3,-2],[-4,-1],[-3,0],[4,-1],[3,0],[0,-6],[-1,-5],[1,-5],[-2,-4],[2,-4],[-3,-3],[3,-3],[-4,-2],[4,-2],[0,-7],[-1,-6],[1,-6],[-2,-5],[2,-5],[-3,-4],[3,-4],[-4,-3],[4,-3],[-5,-2],[5,-2],[0,-8],[-1,-7],[1,-7],[-2,-6],[2,-6],[-3,-5],[3,-5],[-4,-4],[4,-4],[-5,-3],[5,-3],[0,-9],[-1,-8],[1,-8],[-2,-7],[2,-7],[-3,-6],[3,-6],[-4,-5],[4,-5],[-5,-4],[5,-4],[-6,-3],[6,-3],[-1,-9],[1,-9],[-2,-8],[2,-8],[-3,-7],[3,-7],[-4,-6],[4,-6],[-5,-5],[5,-5],[-1,-10],[-2,-9],[1,-10],[2,-9],[-3,-8],[3,-8],[-4,-7],[4,-7],[-5,-6],[5,-6],[-6,-5],[6,-5],[-3,-9],[3,-9],[-4,-8],[4,-8],[-5,-7],[5,-7],[-3,-10],[-4,-9],[3,-10],[4,-9],[-5,-8],[5,-8],[-6,-7],[6,-7]], // 3 sunflower
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[0,-3],[-1,-2],[1,-2],[-2,-1],[2,-1],[0,-4],[-1,-3],[1,-3],[-2,-2],[2,-2],[0,-5],[-1,-4],[1,-4],[-2,-3],[2,-3],[-3,-2],[3,-2],[0,-6],[-1,-5],[1,-5],[-2,-4],[2,-4],[-3,-3],[3,-3],[0,-7],[-1,-6],[1,-6],[-2,-5],[2,-5],[-3,-4],[3,-4],[-4,-3],[4,-3],[0,-8],[-1,-7],[1,-7],[-2,-6],[2,-6],[-3,-5],[3,-5],[-4,-4],[4,-4],[-3,-6],[3,-6],[-4,-5],[4,-5],[-3,-7],[-4,-6],[3,-7],[4,-6],[-4,-7],[4,-7],[-4,-8],[4,-8]], // 4 tulip
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[0,-3],[-1,-2],[1,-2],[0,-4],[-1,-3],[1,-3],[-2,-2],[2,-2],[0,-5],[-1,-4],[1,-4],[0,-6],[-1,-5],[1,-5],[-2,-4],[2,-4],[0,-7],[-1,-6],[1,-6],[0,-8],[-1,-7],[1,-7],[-2,-6],[2,-6],[0,-9],[0,-10],[-1,-9],[1,-9]], // 5 lavender
      [[0,-1],[0,-2],[0,-3],[0,-4],[1,-3],[0,-5],[2,-3],[0,-6],[2,-2],[0,-7],[-1,-6],[3,-2],[2,-1],[0,-8],[-2,-6],[4,-2],[3,-1],[2,0],[0,-9],[-2,-5],[4,-1],[1,-9],[-3,-5],[-2,-4],[4,0],[1,-10],[-4,-5],[-3,-4],[-2,-3],[2,-10],[-4,-4],[3,-10],[-4,-3],[4,-10],[4,-9],[4,-8],[3,-8],[5,-8],[4,-7],[3,-7],[5,-7],[3,-6],[5,-6]], // 6 bluebell
      [[0,-1],[-1,0],[1,0],[0,-2],[-1,-1],[1,-1],[-2,0],[2,0],[0,-3],[-1,-2],[1,-2],[-2,-1],[2,-1],[0,-4],[-1,-3],[1,-3],[0,-5],[-1,-4],[1,-4],[0,-6],[-1,-5],[1,-5],[-2,-4],[2,-4],[0,-7],[-1,-6],[1,-6],[-2,-5],[2,-5],[-3,-4],[3,-4],[0,-8],[-1,-7],[1,-7],[-2,-6],[2,-6],[-3,-5],[3,-5],[-4,-4],[4,-4],[0,-9],[-1,-8],[1,-8],[-3,-6],[3,-6],[-4,-5],[4,-5],[-5,-4],[-4,-3],[5,-4],[4,-3],[0,-10],[-1,-9],[1,-9],[-4,-6],[4,-6],[-5,-5],[5,-5],[-6,-4],[-5,-3],[6,-4],[5,-3],[-1,-10],[1,-10],[-2,-9],[2,-9],[-4,-7],[-5,-6],[4,-7],[5,-6],[-6,-3],[-5,-2],[6,-3],[5,-2],[-2,-10],[2,-10],[-5,-7],[-6,-6],[5,-7],[6,-6],[-5,-8],[-6,-7],[5,-8],[6,-7]], // 7 cosmos
    ];
    // The bed is Wall, not Stone and not bare soil: soil is a powder, so an unsupported
    // planter falls the moment the capture's sim starts and takes the whole plant with it.
    // The row lives in the empty bottom band because a head needs real room. Heads are 13
    // wide since 2026-10-29, so eight no longer fit WEST of x=72, where they have to start:
    // the sand pile and the stardust/pollen exhibits above that column fall to the floor once
    // the capture's sim starts, and they buried the first attempt. Four stand there; the
    // other four stand in two short beds further east, either side of x 150-184, where the
    // wet wall above drips onto the floor.
    line(0, 69, 135, material.Wall);
    line(114, 148, 135, material.Wall);
    line(185, 213, 135, material.Wall);
    // Crown and petal energies sit below CROWN_RESERVE and above the shed floor on
    // purpose, so the exhibit cannot open extra petals or drop them while the page runs.
    const plant = (bx, by, variant, stalk, leaves) => {
      setCell(bx, by, material.Soil, 120, 40, flag.Wet);
      for (let i = 1; i <= stalk; i++) setCell(bx, by - i, material.Stem, 20, 50, i === 1 ? flag.Rooted : 0, variant);
      for (const [lx, ly] of leaves) setCell(bx + lx, by - ly, material.Stem, 12, 40, 0, variant);
    };
    const bloom = (bx, by, variant, stalk, leaves, energy, age, skip = 0) => {
      plant(bx, by, variant, stalk, leaves);
      const cy = by - stalk - 1;
      setCell(bx, cy, material.Flower, energy, age, flag.Rooted, variant);
      const shape = BLOOM_SHAPES[variant & 7];
      // skip drops the last petals, showing a head part way through shedding. Dropping
      // from the end keeps what is left attached: a petal stranded alone has no Flower
      // neighbours, so it correctly renders as a bud and reads as a stray blob here.
      for (const [dx, dy] of shape.slice(0, shape.length - skip)) {
        setCell(bx + dx, cy + dy, material.Flower, Math.max(45, energy - 5), age - 20, 0, variant);
      }
    };
    // The two ENDS of a plant's life, deliberately side by side and the same species, so
    // the only thing that differs between them is the tip. Both are one lone rooted Flower
    // cell on a stalk, and they used to render 52-66 redmean apart — barely over the
    // distance the contrast gate demands between two different MATERIALS — with the spent
    // one still wearing its species colour, so "wait for it" and "already over" were the
    // same picture. A returning player reads a garden off exactly this pair.
    //
    // A spent seed head, drawn under the sim's own test: rooted, past PETAL_SHED_AGE,
    // budget below POLLEN_RESERVE. Those three terms are also what makes it sow at wake.
    // Leaves as the sim unfurls them (unfurl_leaf in sim/src/lib.rs): at every third segment
    // counted from the base (segment 0, ly 1), the side alternating with the plant's column,
    // two cells long up to segment 4. The top segment grows the crown instead.
    const simLeaves = (bx, stalk) => {
      const out = [];
      for (let seg = 1; seg < stalk - 1; seg += 3) {
        const side = (Math.floor(seg / 3) + bx) % 2 === 0 ? -1 : 1;
        for (let reach = 1; reach <= (seg <= 4 ? 2 : 1); reach++) out.push([side * reach, seg + 1]);
      }
      return out;
    };
    plant(2, 134, 2, 4, simLeaves(2, 4));
    setCell(2, 129, material.Flower, 0, 3800, flag.Rooted, 2);
    // An unopened bud is a lone crown with too little budget left to open.
    plant(6, 134, 2, 4, simLeaves(6, 4));
    setCell(6, 129, material.Flower, 90, 20, flag.Rooted, 2);
    // Heads are up to 13 cells wide (dx -6..6), so plants stand 14 apart: one column of gap.
    // A stalk is seven cells, the shortest a plant grows, so it carries two long leaves.
    bloom(17, 134, 0, 7, simLeaves(17, 7), 95, 200);        // cornflower
    bloom(31, 134, 1, 7, simLeaves(31, 7), 95, 200);        // poppy
    bloom(45, 134, 2, 7, simLeaves(45, 7), 95, 200);        // daisy
    bloom(59, 134, 3, 7, simLeaves(59, 7), 95, 200);        // sunflower
    bloom(121, 134, 4, 7, simLeaves(121, 7), 95, 200);       // tulip
    bloom(135, 134, 5, 7, simLeaves(135, 7), 95, 200);       // lavender
    bloom(192, 134, 6, 7, simLeaves(192, 7), 95, 200);       // bluebell
    // A tray of dry painted seed, mixed as a painted patch is: each seed is drawn as the seed of
    // the flower it will grow into (sunflower striped, poppy slate, bluebell blue-black). A Wall
    // tray, under the soil block's shelf and left of the drip's columns, so nothing wets it.
    line(145, 157, 130, material.Wall);
    setCell(145, 129, material.Wall, 0, 0, 0, 0);
    setCell(157, 129, material.Wall, 0, 0, 0, 0);
    for (const [y, x1, x2] of [[129, 146, 156], [128, 147, 155], [127, 149, 153]]) {
      for (let x = x1; x <= x2; x++) setCell(x, y, material.Seed, 50, 30, 0, x * 5 + y * 3);
    }
    // Cosmos: the COMMON spent case, and the one a bare-crown test gets wrong. Its crown
    // is under POLLEN_RESERVE so it renders as husk, while its petals sit at the shed
    // floor of 45 and hold — measured on a real garden, a head runs its budget to zero
    // by ~1200 ticks but almost always keeps a stubborn petal or two hanging on.
    bloom(206, 134, 7, 7, simLeaves(206, 7), 20, 3700, 2);   // cosmos, spent and shedding
    // A seed the sunflower set from pollen, sailing east off it on the breeze: it reads as a
    // plain seed, and the flags are what make it glide.
    setCell(67, 122, material.Seed, 40, 0, flag.Windborne | flag.DriftEast, 3);

    // The two rocks, side by side on one shelf: sandstone on the left, the stone lava cools
    // into on the right. Sandstone is what the slow world makes when a flooded sand bed
    // compacts while the player is away, and the only thing that tells it from lava rock is
    // how it was laid down, so this pair is the whole identity claim. Nine rows tall because
    // the strata repeat every eight, and a shorter block would not show one full cycle.
    // Wall shelf, because stone falls; open sky above, clear of the sand pile's columns.
    line(180, 205, 34, material.Wall);
    rect(182, 192, 25, 33, material.Stone, 0, 90, flag.Bedded);
    rect(195, 203, 25, 33, material.Stone, 0, 90);

    // A slick one cell deep on a dry soil bed: what a pour onto a garden comes to rest as, and
    // the one place oil draws its petrol film. Bare soil showing at both ends for comparison.
    // Wall stand, because soil falls; the bed sits inside it so no grain slides off the edge.
    line(194, 214, 52, material.Wall);
    rect(195, 213, 49, 51, material.Soil, 20, 40);
    line(198, 210, 48, material.Oil, 70, 20);

    // Geology: a larger stone mass with mineral veins and an old patinated wall.
    rect(24, 44, 44, 56, material.Stone, 0, 60);
    line(24, 44, 57, material.Wall);
    rect(208, 217, 96, 106, material.Wall, 0, 20000);

    // Constellation etching: stardust resting on stone/wall leaves cosmic glitter veins.
    rect(184, 196, 100, 106, material.Stone, 36, 90, flag.Cosmic);
    line(184, 196, 107, material.Wall);
    rect(198, 206, 98, 106, material.Wall, 36, 90, flag.Cosmic);
    for (const [x, y] of [[186, 98], [191, 97], [200, 96]]) setCell(x, y, material.Stardust, 190, 30, 0, x);

    // Vitrified glass: a fresh warm pane beside the lava pool, and a cooled pane deep
    // enough to show true interior (see-through) against open night, not just its rims.
    rect(139, 151, 74, 75, material.Glass, 0, 12);
    rect(96, 110, 100, 108, material.Glass, 0, 220);
    line(96, 110, 109, material.Sand, 0, 60);
    line(96, 110, 110, material.Wall);
    // Dewed pane: a fogged, wet terrarium wall so the condensation film and droplet
    // runs are reviewable over the new transparent base.
    rect(84, 90, 100, 108, material.Glass, 40, 90, flag.Wet);
    setCell(85, 99, material.Steam, 200, 20);
    line(84, 90, 109, material.Wall);

    // Vitrify flash, clear of the lava pool so the bloom is attributable to the glass
    // itself: an age-0 pane still white-hot from fusing, beside the same pane cooled.
    // (The lava-side exhibit sits inside lava's own halo and cannot evidence this.)
    rect(178, 184, 64, 70, material.Glass, 0, 0);
    rect(187, 191, 64, 70, material.Glass, 0, 220);
    line(178, 191, 71, material.Wall);

    // The rune states at the brush a player actually uses (four, since a spring can hold a
    // lesson under ice). Every other wellspring
    // exhibit on this board is one to three cells, and that is exactly the sampling bias
    // that let this element be "fixed" four times: its identity used to be an edge
    // treatment, edge cells are 80% of a five-cell stamp but 41% of the default 49-cell
    // disc, and the state wash that replaced it lives in the block's BODY, which does not
    // exist below radius 2. npm run renderer:probe sweeps four brush sizes now; without this the
    // picture a human reviews still showed only specks, so a body-wash regression would
    // pass every capture.
    //
    // Set into a wall slab on purpose, and sealed: an attuned spring at this size pours,
    // and an open one would flood the board before the shutter. The casing is scaffolding
    // in the same spirit as every other Wall stand here, and it makes the three blocks a
    // controlled comparison by giving them one identical surround.
    {
      const disc = (cx, cy, r, kind, energy, flags = 0) => {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r) setCell(cx + dx, cy + dy, kind, energy, 40, flags, cx + dx + cy + dy);
        }
      };
      // A ONE-CELL ring is enough to seal the pour -- it walks up to WELLSPRING_REACH
      // through its own material and breaks on the first cell that is not, so a single
      // course of wall stops it dead. A thick slab was the first version and it swamped
      // the blocks at true size: the exhibit exists to be LOOKED at, and two of the three
      // vanished into brick. Against the night they read at a glance.
      const ring = (cx, cy, kind) => {
        for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
          const d = dx * dx + dy * dy;
          if (d > 16 && d <= 25) setCell(cx + dx, cy + dy, kind, 0, 200, 0, cx + dx);
        }
      };
      ring(158, 8, material.Wall);
      disc(158, 8, 4, material.Wellspring, material.Water);   // remembering
      ring(174, 8, material.Wall);
      disc(174, 8, 4, material.Wellspring, 0);                // sleeping
      // Listening: the ice has to TOUCH the block, and the sim's chill is a per-cell
      // neighbour test, so only the rim reads chilled however much ice is piled on. That
      // is the honest picture rather than a flattering one -- see the shell-and-core note
      // in docs/decisions/0003-wellspring-states.md. Its ring is ice rather than wall for that reason, so
      // this one exhibit does not share the others' surround.
      ring(190, 8, material.Ice);
      disc(190, 8, 4, material.Wellspring, 0);
      // Learned: chilled like the one beside it, but holding a lesson (sand, with the rooted
      // flag that latches it on a wellspring). Its rim shows what it learned under a rime, which
      // is the fourth state renderer:probe gates against listening and dormant.
      ring(206, 8, material.Ice);
      disc(206, 8, 4, material.Wellspring, material.Sand, flag.Rooted);
    }

    // Attunement legibility at the smallest placement: a single attuned block beside a
    // single dormant one. Moonwater is the closest attuned hue to the dormant pewter,
    // so this pair is the honest worst case for telling lit from unlit at one cell.
    setCell(180, 76, material.Wellspring, material.Moonwater, 40, 0, 3);
    setCell(184, 76, material.Wellspring, 0, 40, 0, 3);
    setCell(180, 77, material.Wall); setCell(184, 77, material.Wall);

    // Water-type contrast: ordinary water picks up earth/oil/life contact, moonwater lights hard surfaces.
    line(118, 127, 90, material.Moonwater, 140, 22, flag.Cosmic);
    line(154, 166, 88, material.Moonwater, 140, 22, flag.Cosmic);
    line(92, 103, 91, material.Water, 80, 28);
    line(96, 104, 90, material.Oil, 70, 22);
    line(88, 93, 92, material.Soil, 120, 28, flag.Wet);

    // Wellspring pair: a water-attuned block pouring into a walled basin, and a dormant block beside it.
    rect(160, 168, 118, 118, material.Wall);
    setCell(160, 117, material.Wall); setCell(168, 117, material.Wall);
    setCell(160, 116, material.Wall); setCell(168, 116, material.Wall);
    for (const [x, y] of [[163, 112], [164, 112], [165, 112]]) setCell(x, y, material.Wellspring, material.Water, 40, 0, x);
    setCell(172, 117, material.Wellspring, 0, 40, 0, 1);

    // A third wellspring state: a spring held under a chill is LISTENING, and re-drinks the
    // next source that touches it. That is the least discoverable rule in the game — only
    // two gestures and about six seconds (docs/MATERIAL_AUDIT.md), but nothing in play
    // suggests trying them — and nothing said so on screen until the renderer grew a rune
    // state for it.
    // Placed beside the dormant block on purpose: waiting must not read as asleep.
    setCell(176, 117, material.Wellspring, 0, 40, 0, 2);
    setCell(176, 116, material.Ice, 0, 200, 0, 1);
    setCell(176, 118, material.Wall);

    // Firework arc: an inert rocket powder charge on stone and a lit grain climbing mid-flight.
    line(126, 134, 108, material.Wall);
    for (const [x, y] of [[128, 107], [129, 107], [130, 107], [131, 107], [129, 106], [130, 106]]) setCell(x, y, material.Rocket, 0, 30, 0, x);
    setCell(122, 96, material.Rocket, 235, 6, 0, 2);

    // Firework burst: a spark shell in festive hues (gold, rose, mint, sky) that reads apart
    // from cool Stardust. The variant is the spark's BIRTH DIRECTION and is what picks its
    // hue, so each cell here carries the SPARK_DIRS index for the arm it sits on — compass
    // order, north at 0, clockwise. Getting that wrong (it used to be variant = x) meant
    // the board could show four colours while proving nothing about which arms match.
    //
    // **This exhibit is partly a lie and cannot be fixed here.** A spark loses 10 energy a
    // tick and dies below COLD_CHAR_ENERGY, so 190 buys about 16 ticks; visual QA settles
    // the live scene for 600ms, roughly 36 ticks, and the cap on imported energy is 255,
    // which buys 22. No spark placed in this fixture can survive to the shutter. What the
    // capture shows is the two or three that drifted, not a shell. Spark colour is reviewed
    // by driving a real burst and capturing frames, not from this board.
    for (const [x, y, dir] of [
      [130, 86, 0], [133, 88, 1], [135, 90, 2], [134, 94, 3],
      [130, 96, 4], [126, 94, 5], [125, 90, 6], [127, 88, 7],
    ]) setCell(x, y, material.Spark, 190, 8, 0, dir);

    // Mushrooms (2026-12-16): the six designs a fungus mat pushes up, each standing whole on a
    // one-row mat on a wall shelf, in the empty sky at the top. They are sim cells, not a
    // drawing: the base sits on the mat with the fruit and base flags, every other cell carries
    // the fruit flag at its offset from the base, and the design is the variant. The shapes are
    // the engine's own, written in above. Steam and smoke rise into this strip from below within
    // 40 ticks, so the shelf spans it; and the mat has nothing to eat and every mushroom is
    // young, so nothing fruits, rots or crumbles before the shutter. The blue cone stands on a
    // charged patch of mat, as it does in play.
    line(62, 136, 17, material.Wall);
    for (let x = 62; x <= 136; x++) setCell(x, 16, material.Fungus, 80, 300, x >= 125 ? flag.Cosmic : 0, x * 3 + 16);
    for (const [bx, design] of [[69, 0], [82, 1], [93, 2], [105, 3], [118, 4], [130, 5]]) {
      const charge = design === 5 ? flag.Cosmic : 0;
      setCell(bx, 15, material.Fungus, 0, 400, mushroomFlag.fruit | mushroomFlag.base | charge, design);
      for (const [dx, dy] of mushroomShapes[design]) setCell(bx + dx, 15 + dy, material.Fungus, 0, 400, mushroomFlag.fruit | charge, design);
    }

    let binary = "";
    for (let i = 0; i < cells.length; i += 0x8000) binary += String.fromCharCode(...cells.slice(i, i + 0x8000));
    localStorage.setItem("cozy-pixel-sandbox:scene:v1", JSON.stringify({
      format: "CXS2",
      width,
      height,
      tick: 0,
      engine: "wasm",
      cells: btoa(binary),
      savedAt: new Date().toISOString(),
      metadata: { app: "cozy-pixel-sandbox", title: "${MATERIAL_SHOWCASE_TITLE}", room: "snow-window", mood: "rain", musicProvider: "generated" }
    }));
    document.querySelector('[data-testid="load-scene"]').click();
    return true;
  })()`;
}
