F="sim/src/lib.rs"; s=open(F).read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
def cut(a,b,new):
    global s
    assert s.count(a)==1,(s.count(a),a[:90]); i=s.index(a); j=s.index(b,i); s=s[:i]+new+s[j:]
cut("/// These two blobs may clear the banks.","/// It heaps up no higher than this","""/// The whole splash leans in together, until even the blob that goes furthest comes down this many cells inside the
/// bank, or a small pool is rock round its edge after a few landings. Its highest cell is down this many ticks later
/// than its middle.
const LAVA_KEEPS: i32 = 2;
const LAVA_LATER: i32 = 4;
""")
cut("/// Lava less deep than this under the rock","/// A blob back in the pool","""/// It digs to either side of where it has got to until it finds some.
const LAVA_TRIES: i32 = 48;
/// How big a splash is: as many deep as the lava is up to `LAVA_ROCK`, all that one rock throws, and
/// `LAVA_SHOWER` for a whole shower in a pool one deeper. With too little lava round it for its blobs it is smaller.
const LAVA_ROCK: i32 = 5;
const LAVA_SHOWER: i32 = 6;
/// A pool is no deeper than this to a splash, which digs no further.
const LAVA_DUG: i32 = 9;
/// What thinner lava throws, one deep first: how high it goes, in hundredths, which blob and its twin, how many
/// columns of the crown and how much of each, and how long a neck its big blob is on, if it has one. It is dug from
/// wide round the strike, a layer at a time, and trails strings this long.
const LAVA_THIN: [(i32, i32, i32, i32, i32); 4] = [(78, 2, 0, 0, 0), (96, 2, 1, 6, 0), (88, 0, 2, 9, 9), (94, 0, 3, 12, 16)];
const LAVA_THIN_BOWL: [i32; 1] = [14];
const LAVA_THIN_STRING: i32 = 6;
/// The blob that goes furthest in a splash of each size.
const LAVA_FAR: [i32; 6] = [2, 2, 0, 0, 2, 4];
""")
r("/// of lava and how far that runs to the west and east, whether a whole shower struck it, how much of it has gone\n/// up,","/// of lava, how big a splash that is and how far the pool runs to the west and east, whether a whole shower struck\n/// it, how much of it has gone up,")
r("    lava: bool,\n    reach: [i32; 2],","    lava: bool,\n    size: i32,\n    reach: [i32; 2],")
r("/// One cell of a splash: the age it carries at the start, how long after the strike it goes, the column it goes\n/// up from,","/// One cell of a splash: the column of the pool it comes from (for a blob, that of its middle), the age it carries at\n/// the start, how long after the strike it goes, the column it goes up from,")
r("struct Spray {\n    mark: i32,","struct Spray {\n    root: i32,\n    mark: i32,")
r("        Spray {\n            mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,","        Spray {\n            root: 0,\n            mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,")
r("""            let left = tall - row;
            return Spray {
                mark,
                late: 0,
                way,
                foot: way * (LAVA_CROWN_FOOT[size] + part),""","""            let left = tall - row;
            let foot = way * (LAVA_CROWN_FOOT[size] + part);
            return Spray {
                root: foot,
                mark,
                late: 0,
                way,
                foot,""")
r("let blob = Spray { mark, late, way, foot,","let blob = Spray { root: foot, mark, late, way, foot,")
r("let middle = Spray { mark, late: LAVA_BIG_LATE","let middle = Spray { root: 0, mark, late: LAVA_BIG_LATE")
cut("    /// The column of the pool a cell of lava comes from: for a blob","    fn tall(sheet: i32","""    fn part(&self) -> i32 {
        self.mark / (SPRAY_ROWS * SPRAY_TICKS)
    }

    /// Whether it is part of a blob the crown throws.
    fn is_blob(&self) -> bool {
        (LAVA_CROWN..LAVA_BIG_BLOB).contains(&self.part())
    }

    /// Whether it is part of the round of any blob, and not its string or its neck.
    fn is_lump(&self) -> bool {
        let row = self.mark / SPRAY_TICKS % SPRAY_ROWS;
        self.part() == LAVA_BIG_BLOB || self.is_blob() && lump_cell(LAVA_BLOBS[(self.part() - LAVA_CROWN) as usize].3, row).is_some()
    }

    /// All of a lava splash of a size, in the order it is dug. What goes whole or not at all is a group.
    fn groups(size: i32) -> Vec<Vec<Self>> {
        let big = size == LAVA_SHOWER;
        let blob = |blob: i32, row: i32| Self::molten(LAVA_CROWN + blob, row, big, LAVA_BLOBS[blob as usize].0.signum());
        let round = |blob: i32| lump_cells(LAVA_BLOBS[blob as usize].3);
        let lump = |at: i32| (0..round(at)).map(|row| blob(at, row)).collect::<Vec<_>>();
        let string = |at: i32, long: i32| (round(at)..round(at) + long).map(move |row| vec![blob(at, row)]);
        let middle: Vec<_> = (0..lump_cells(LAVA_BIG_SIZE[big as usize])).map(|row| Self::molten(LAVA_BIG_BLOB, row, big, 1)).collect();
        let mut all = Vec::new();
        if size < LAVA_ROCK {
            let (_, at, columns, rows, neck) = LAVA_THIN[size as usize - 1];
            all.extend([lump(at), lump(at + 1)]);
            if neck > 0 {
                all.push(middle);
            }
            for row in 0..rows {
                for part in 0..columns {
                    all.extend([1, -1].map(|way| vec![Self::molten(part, row, false, way)]));
                }
            }
            all.extend((1..neck).map(|row| vec![Self::molten(LAVA_BIG_BLOB + 1, row, false, 1)]));
            all.extend(string(at, LAVA_THIN_STRING));
            all.extend(string(at + 1, LAVA_THIN_STRING));
            return all;
        }
        for at in 0..if big { 6 } else { 4 } {
            let up = LAVA_BLOBS[at as usize].1;
            all.push(lump(at));
            all.extend(string(at, if big { up * 59 / 50 } else { up } / 15 - 1));
        }
        for row in 0..LAVA_CROWN_TALL[big as usize] {
            for part in 0..LAVA_CROWN {
                // Its outer face is the shorter, so the lip is thin.
                if part < LAVA_CROWN - 1 || row * 4 <= LAVA_CROWN_TALL[big as usize] * 3 {
                    all.extend([1, -1].map(|way| vec![Self::molten(part, row, big, way)]));
                }
            }
        }
        all.push(middle);
        for row in 1..LAVA_NECK_TALL {
            for (column, from) in LAVA_NECK.iter().enumerate() {
                for way in [1, -1] {
                    if row >= *from && (column > 0 || way == 1) {
                        all.push(vec![Self::molten(LAVA_BIG_BLOB + 1 + column as i32, row, big, way)]);
                    }
                }
            }
        }
        all
    }

""")
r("""        match (self.lava, self.big) {
            (false, _) => &SPLASH_BOWL,
            (true, false) => &LAVA_BOWL,
            (true, true) => &LAVA_BIG_BOWL,
        }""","""        match self.size {
            _ if !self.lava => &SPLASH_BOWL,
            ..LAVA_ROCK => &LAVA_THIN_BOWL,
            LAVA_SHOWER => &LAVA_BIG_BOWL,
            _ => &LAVA_BOWL,
        }""")
cut("    /// A cell of lava, leaning out only as far as its pool goes.","impl Universe {\n    pub fn new(","""    /// A cell of lava, going up only as high as its pool is deep, and out only as far as it goes.
    fn fit(&self, spray: Spray) -> Spray {
        let tall = LAVA_THIN.get(self.size as usize - 1).map_or(100, |thin| thin.0);
        let reach = self.reach[(spray.way > 0) as usize] - LAVA_KEEPS;
        let moves = if spray.is_blob() { spray.way * (reach - spray.root.abs()).min(0) } else { 0 };
        // All of it leans in as much as the blob that goes furthest has to, or one flies through another.
        let far = Spray::molten(LAVA_CROWN + LAVA_FAR[self.size as usize - 1], 0, self.big, spray.way);
        let lands = far.out * (far.up * tall / (100 * far.fall) + LAVA_LATER) / 100;
        let room = (reach - far.root.abs()).max(0);
        let out = if lands > room { spray.out * room / lands } else { spray.out };
        Spray { root: spray.root + moves, foot: spray.foot + moves, up: spray.up * tall / 100, out, ..spray }
    }
}

""")
cut("    /// A rock strikes a pond, or a pool of lava, at column `x`","    fn is_splashing(","""    /// A rock strikes a pond, or a pool of lava, at column `x`, at or near row `y`: wide enough to stand a crown on,
    /// and a pond at least two deep. Rocks that land together make one splash.
    fn strike_pond(&mut self, x: i32, y: i32, lava: bool, next: &[Cell]) {
        let Some(y) = self.pond_top(x, y, lava, next) else { return };
        if self.is_splashing(x, y) || [-2, 2].iter().any(|dx| self.pond_top(x + dx, y, lava, next).is_none()) {
            return;
        }
        let mut rocks = 0;
        for cy in y - 34..=y {
            for cx in x - 12..=x + 12 {
                if self.cell_or_wall(cx, cy, next).kind == Material::Meteor as u8 {
                    rocks += 1;
                }
            }
        }
        let sprung = next.iter().any(|cell| cell.kind == Material::Wellspring as u8);
        let reach = [-1, 1].map(|way| {
            (1..SPLASH_CALMS).fold(0, |reach, off| {
                let goes_on = off - reach <= LAVA_GAP && self.pond_top(x + way * off, y, lava, next).is_some();
                if goes_on { off } else { reach }
            })
        });
        let big = rocks >= SPLASH_SHOWER;
        let mut splash = Splash { x, y, beat: 0, lava, size: 0, reach, big, dug: 0, sprung, waiting: Vec::new() };
        if lava {
            self.fill_lava(&mut splash, next);
        } else {
            for sheet in 0..SPRAY_RING {
                for row in 0..Spray::tall(sheet, big) {
                    for way in [1, -1] {
                        let spray = Spray::new(sheet, row, big, way);
                        // It goes up where there is water, not through the bank.
                        if (spray.foot != 0 || way == 1) && self.pond_top(x + spray.foot, y, lava, next).is_some() {
                            splash.waiting.push(spray);
                        }
                    }
                }
            }
            splash.waiting.sort_by_key(|spray| -spray.up);
        }
        self.splashes.push(splash);
    }

    /// As big a splash as a pool of lava is deep, and has lava for. A blob goes whole or not at all: half of one is
    /// only a bit of lava.
    fn fill_lava(&self, splash: &mut Splash, next: &[Cell]) {
        splash.size = self.lava_deep(splash.x, splash.y, next).min(if splash.big { LAVA_SHOWER } else { LAVA_ROCK });
        loop {
            splash.big = splash.size == LAVA_SHOWER;
            let mut goes: Vec<Vec<Spray>> =
                Spray::groups(splash.size).iter().map(|group| group.iter().map(|&spray| splash.fit(spray)).collect()).collect();
            // A blob keeps off the bank, and where there is room for one alone it goes up in the middle.
            goes.retain(|group| {
                let spray = group[0];
                self.pond_top(splash.x + spray.root, splash.y, true, next).is_some()
                    && !(spray.is_blob() && spray.way < 0 && spray.root > -LAVA_KEEPS)
            });
            let mut left = self.lava_to_throw(splash, next);
            let lumps: usize = goes.iter().filter(|group| group[0].is_lump()).map(Vec::len).sum();
            if splash.size >= LAVA_ROCK && lumps as i32 > left {
                splash.size -= 1;
                continue;
            }
            for group in goes {
                if group[0].is_lump() {
                    if group.len() as i32 > left {
                        continue;
                    }
                    left -= group.len() as i32;
                }
                splash.waiting.extend(group);
            }
            return;
        }
    }

    /// How much lava a splash can still dig. It leaves the bed covered, unless one layer is all there is.
    fn lava_to_throw(&self, splash: &Splash, next: &[Cell]) -> i32 {
        let (wide, leaves) = (splash.bowl()[0], if splash.size > 1 { 1 } else { 0 });
        (-wide..=wide).map(|off| (self.lava_deep(splash.x + off, splash.y, next) - leaves).max(0)).sum()
    }

    /// How deep the lava lies in a column, as far down as a splash digs.
    fn lava_deep(&self, x: i32, y: i32, next: &[Cell]) -> i32 {
        let Some(top) = self.pond_top(x, y, true, next) else { return 0 };
        (top..top + LAVA_DUG).take_while(|&row| is_still(self.cell_or_wall(x, row, next), true)).count() as i32
    }

""")
r("            let shared = if splash.big { SPLASH_SHARED_BIG }","            let shared = if splash.big || splash.lava { SPLASH_SHARED_BIG }")
r("    /// The row of a pond's surface in a column, near a row, if it is two deep there.","    /// The row of a pond's surface in a column, near a row, if it is two deep there. Lava is a pool however thin.")
r("        still(top + 1).then_some(top)","        (lava || still(top + 1)).then_some(top)")
r("        for spray in std::mem::take(&mut splash.waiting) {\n","""        let waiting = std::mem::take(&mut splash.waiting);
        // The crown and the strings leave enough for the blobs still to come.
        let blobs = waiting.iter().filter(|spray| lava && spray.is_lump()).count() as i32;
        let mut spare = if lava { self.lava_to_throw(splash, next) - blobs } else { 0 };
        for spray in waiting {
""")
cut("            let at = (x + spray.foot + out, y - up);","            if !self.lift_splash(splash, dug, at, spray.mark + t","""            let (cx, cy) = (x + spray.foot + out, y - up);
            let mark = spray.mark + t;
            let flags = flags | if spray.way > 0 { FLAG_DRIFT_EAST } else { 0 };
            let due = lava && spray.is_lump();
            // The crown lets go of its blobs: where it is in a blob's place, that much of it is the blob.
            let there = self.cell_or_wall(cx, cy, next);
            if due && up >= 1 && there.kind == Material::Lava as u8 && is_airborne(there) && !Spray::of(there).is_lump() {
                let there = self.idx(cx as u32, cy as u32);
                next[there].age = mark as u16;
                next[there].flags = next[there].flags & !(FLAG_BIG_SPLASH | FLAG_DRIFT_EAST) | flags;
                continue;
            }
            // Each cell leaves the first moment there is room for it over the pond, which is what spaces a
            // sheet out: going up all at once they would share a few places, and most of it would be lost. Lava
            // steers itself (`fly_lava`), so it can go up beside its place.
            let near = &SPRAY_BESIDE[..if lava { SPRAY_BESIDE.len() } else { 1 }];
            let at = near.iter().map(|(dx, dy)| (cx + dx, cy + dy)).find(|&(nx, ny)| self.is_open(nx, ny, next));
            let Some(at) = at.filter(|_| up >= 1 && (!lava || due || spare > 0)) else {
                splash.waiting.push(spray);
                continue;
            };
            // A cell that waited starts as high as it would be by now, which could be on top of a lid.
            if !self.is_clear((x + if lava { spray.root } else { spray.foot }, y), at, lava, next) {
                continue;
            }
            if !due {
                spare -= 1;
            }
            dug += 1;
""")
r("            if !self.lift_splash(splash, dug, at, spray.mark + t, flags, next) {","            if !self.lift_splash(splash, dug, at, mark, flags, next) {")
r("for tries in 0..if lava { 24 } else { 12 }","for tries in 0..if lava { LAVA_TRIES } else { 12 }")
r("if is_still(cell, lava) && is_still(self.cell_or_wall(x, y + 1, next), lava) {","if is_still(cell, lava) && (lava && splash.size == 1 || is_still(self.cell_or_wall(x, y + 1, next), lava)) {")
r("                    next[to].flags |= flags;\n                    return true;","                    // A blob that has not melted in yet is marked with the bit a whole shower is.\n                    next[to].flags = next[to].flags & !FLAG_BIG_SPLASH | flags;\n                    return true;")
r("""                let (out, up) = splash.fit(spray).at(t);
                (splash.x + spray.foot + out - x, splash.y - up - y)""","""                let spray = splash.fit(spray);
                let (out, up) = spray.at(t);
                (splash.x + spray.foot + out - x, splash.y - up - y)""")
r("        let pool = from.filter(|splash| splash.holds(x, y + 1));","""        // What it comes down on can be a pebble or dust lying in the pool, which is not the bank.
        let under = self.cell_or_wall(x, y + 1, next);
        let rubble = if lies_loose(under) || under.kind == Material::Lava as u8 { LAVA_HEAP } else { 0 };
        let pool = from.filter(|splash| splash.holds(x, y + 1 + rubble));""")
r("        if pool.is_none() && !is_still(self.cell_or_wall(x, y + 1, next), true) {","        if pool.is_none() && !is_still(under, true) {")
i=s.index("const LAVA_CROWN: i32 = 4;"); k=s.rfind("\n/// Lava answers a rock too",0,i)
s=s[:k]+"\n/// Where a cell of a splash can go up: its own place, or for lava one beside it.\nconst SPRAY_BESIDE: [(i32, i32); 5] = [(0, 0), (0, -1), (1, 0), (-1, 0), (0, 1)];"+s[k:]
open(F,"w").write(s)
