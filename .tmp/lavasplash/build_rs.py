# Writes the lava splash into sim/src/lib.rs, once, from f181fe9. python3 build_rs.py
import re
F="sim/src/lib.rs"; s=open(F).read()
def sub(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:100]); s=s.replace(a,b)
for a,b in (("throw_water","throw_splash"),("lift_water","lift_splash"),("raise_water","raise_splash")): s=s.replace(a,b)
sub("const SPLASH_PULL: i32 = 22;","const SPLASH_FALL: i32 = 11;")
sub("/// The foot of a sheet goes up this fast, and what is up slows by this much a tick, in hundredths of a cell.","/// The foot of a sheet goes up this fast, and by `t` ticks it has fallen back this much times `t` squared, in\n/// hundredths of a cell.")
sub("""const SPRAY_RING: i32 = SPLASH_SHEETS.len() as i32;
""","""const SPRAY_RING: i32 = SPLASH_SHEETS.len() as i32;

/// Lava answers a rock too, but thickly (`docs/decisions/0044-lava-crown.md`). A crown four cells thick heaves
/// up, its lip lets go of glowing blobs on strings, and as it slumps one big blob climbs out of the middle on a
/// neck. Parts in the order of the marks they carry: the crown's columns from the inside out, the blobs, the
/// big blob, and its neck from the middle out. Every pair is for one rock and for a whole shower.
const LAVA_CROWN: i32 = 4;
const LAVA_CROWN_FOOT: [i32; 2] = [4, 6];
const LAVA_CROWN_TALL: [i32; 2] = [27, 34];
const LAVA_CROWN_UP: [i32; 2] = [100, 121];
const LAVA_CROWN_LEAN: [i32; 2] = [41, 49];
/// Each blob by the column it leaves from, how fast it goes up and out, its size (`lump_cell`) and how long
/// after the strike it goes. The last two are a shower's.
const LAVA_BLOBS: [(i32, i32, i32, i32, i32); 6] =
    [(6, 208, 62, 10, 4), (-6, 222, 52, 10, 6), (8, 168, 98, 8, 7), (-8, 156, 106, 8, 5), (7, 240, 82, 20, 9), (-7, 214, 90, 20, 8)];
const LAVA_BIG_BLOB: i32 = LAVA_CROWN + LAVA_BLOBS.len() as i32;
const LAVA_BIG_SIZE: [i32; 2] = [20, 40];
const LAVA_BIG_UP: [i32; 2] = [182, 207];
const LAVA_BIG_LATE: [i32; 2] = [27, 30];
/// The neck, by how far down it each of its columns starts: thin at the top.
const LAVA_NECK: [i32; 3] = [1, 9, 25];
const LAVA_NECK_TALL: i32 = 34;
/// The foot of the crown and of the neck, and the end of a blob's string, go up this fast.
const LAVA_FOOT: i32 = 30;
const LAVA_STRING_FOOT: i32 = 50;
/// How thickly it falls back (`SPLASH_FALL`): the blobs a little faster than the rest.
const LAVA_FALL: i32 = 4;
const LAVA_BLOB_FALL: i32 = 6;
const LAVA_BOWL: [i32; 8] = [11, 10, 9, 8, 7, 6, 4, 2];
const LAVA_BIG_BOWL: [i32; 9] = [14, 13, 12, 11, 10, 9, 8, 6, 3];
/// A blob back in the pool keeps its shape for this many ticks, and as many more by its variant, then melts in.
const LUMP_HOLDS: u16 = 60;
const LUMP_VARIES: u16 = 8;
""")
sub("""/// On water and moonwater, the windborne bit marks a cell a meteor threw into the air, until it comes down
/// (`throw_splash`), the drift bit which way, and the bedded bit that a whole shower threw it.
const FLAG_AIRBORNE: u16 = FLAG_WINDBORNE;
const FLAG_BIG_SPLASH: u16 = FLAG_BEDDED;
""","""/// On water, moonwater and lava, the windborne bit marks a cell a meteor threw into the air, until it comes down
/// (`throw_splash`), the drift bit which way, and the bedded bit that a whole shower threw it.
const FLAG_AIRBORNE: u16 = FLAG_WINDBORNE;
const FLAG_BIG_SPLASH: u16 = FLAG_BEDDED;
/// On lava that is not in the air, the bedded bit marks a blob that has come down and not melted in yet.
const FLAG_LUMP: u16 = FLAG_BEDDED;
""")
sub("""/// A splash: the column and row of the pond's surface that was struck, how many ticks ago, whether by a whole
/// shower, whether a wellspring is on the board, and the water still to go up, quickest first.
struct Splash {
    x: i32,
    y: i32,
    beat: i32,
    big: bool,
""","""/// A splash: the column and row of the pond's surface that was struck, how many ticks ago, whether it is a pool
/// of lava, whether a whole shower struck it, how much of it has gone up, whether a wellspring is on the board,
/// and what is still to go up, first come first.
struct Splash {
    x: i32,
    y: i32,
    beat: i32,
    lava: bool,
    big: bool,
    dug: i32,
""")
sub("""/// One cell of a splash: the age it carries at the start, the column it goes up from and how fast it goes up
/// and out.
#[derive(Clone, Copy)]
struct Spray {
    mark: i32,
    way: i32,
    foot: i32,
    up: i32,
    out: i32,
}
""","""/// One cell of a splash: the age it carries at the start, how long after the strike it goes, the column it goes
/// up from, how much higher or lower than the middle of its blob it is, how fast it goes up and out, and how
/// fast it falls back.
#[derive(Clone, Copy)]
struct Spray {
    mark: i32,
    late: i32,
    way: i32,
    foot: i32,
    rise: i32,
    up: i32,
    out: i32,
    fall: i32,
}
""")
sub("""            mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,
            way,
            foot: way * (foot + if big && crown { 3 } else { 0 }),
""","""            mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,
            late: if crown { 0 } else { SPLASH_JET_LATE },
            way,
            foot: way * (foot + if big && crown { 3 } else { 0 }),
            rise: 0,
""")
sub("""            out: lean * left * left / (tall * tall) + lean * ahead / 16,
        }
    }
""","""            out: lean * left * left / (tall * tall) + lean * ahead / 16,
            fall: SPLASH_FALL,
        }
    }

    /// The same for lava. A blob's rows are the cells of its head, then its string.
    fn molten(part: i32, row: i32, big: bool, way: i32) -> Self {
        let size = big as usize;
        let mark = (part * SPRAY_ROWS + row) * SPRAY_TICKS;
        if part < LAVA_CROWN {
            let (tall, lean) = (LAVA_CROWN_TALL[size], LAVA_CROWN_LEAN[size]);
            let left = tall - row;
            return Spray {
                mark,
                late: 0,
                way,
                foot: way * (LAVA_CROWN_FOOT[size] + part),
                rise: 0,
                up: LAVA_FOOT + LAVA_CROWN_UP[size] * left / tall,
                out: 4 + lean * (3 * left * left + left * tall) / (4 * tall * tall),
                fall: LAVA_FALL,
            };
        }
        if part < LAVA_BIG_BLOB {
            let (foot, up, lean, lump, late) = LAVA_BLOBS[(part - LAVA_CROWN) as usize];
            let (up, lean) = if big { (up * 59 / 50, lean * 6 / 5) } else { (up, lean) };
            let blob = Spray { mark, late, way, foot, rise: 0, up, out: lean, fall: LAVA_BLOB_FALL };
            if let Some((dx, dy)) = lump_cell(lump, row) {
                return Spray { foot: foot + way * dx, rise: -dy, ..blob };
            }
            let string = up / 15;
            let left = string - 1 - (row - lump_cells(lump));
            return Spray { up: LAVA_STRING_FOOT + (up - LAVA_STRING_FOOT) * left / string, out: lean * left / string, ..blob };
        }
        let up = LAVA_BIG_UP[size];
        let middle = Spray { mark, late: LAVA_BIG_LATE[size], way, foot: 0, rise: 0, up, out: 0, fall: LAVA_FALL };
        if part == LAVA_BIG_BLOB {
            let (dx, dy) = lump_cell(LAVA_BIG_SIZE[size], row).unwrap_or((0, 0));
            return Spray { foot: dx, rise: -dy, ..middle };
        }
        Spray { foot: way * (part - LAVA_BIG_BLOB - 1), up: up - row * (up - LAVA_FOOT) / LAVA_NECK_TALL, ..middle }
    }

    /// All of a lava splash, in the order it is dug: the blobs first, or the crown takes what they need.
    fn all_molten(big: bool) -> Vec<Self> {
        let mut all = Vec::new();
        for (part, blob) in LAVA_BLOBS.iter().enumerate().take(if big { 6 } else { 4 }) {
            let part = LAVA_CROWN + part as i32;
            let up = if big { blob.1 * 59 / 50 } else { blob.1 };
            for row in 0..lump_cells(blob.3) + up / 15 - 1 {
                all.push(Self::molten(part, row, big, blob.0.signum()));
            }
        }
        for row in 0..LAVA_CROWN_TALL[big as usize] {
            for part in 0..LAVA_CROWN {
                // Its outer face is the shorter, so the lip is thin.
                if part < LAVA_CROWN - 1 || row * 4 <= LAVA_CROWN_TALL[big as usize] * 3 {
                    all.extend([1, -1].map(|way| Self::molten(part, row, big, way)));
                }
            }
        }
        for row in 0..lump_cells(LAVA_BIG_SIZE[big as usize]) {
            all.push(Self::molten(LAVA_BIG_BLOB, row, big, 1));
        }
        for row in 1..LAVA_NECK_TALL {
            for (column, from) in LAVA_NECK.iter().enumerate() {
                for way in [1, -1] {
                    if row >= *from && (column > 0 || way == 1) {
                        all.push(Self::molten(LAVA_BIG_BLOB + 1 + column as i32, row, big, way));
                    }
                }
            }
        }
        all
    }
""")
sub("""        Self::new(place / SPRAY_ROWS, place % SPRAY_ROWS, cell.flags & FLAG_BIG_SPLASH != 0, way)
""","""        let make = if cell.kind == Material::Lava as u8 { Self::molten } else { Self::new };
        make(place / SPRAY_ROWS, place % SPRAY_ROWS, cell.flags & FLAG_BIG_SPLASH != 0, way)
""")
sub("(self.way * ((self.out * t + 50) / 100), (self.up * t - SPLASH_PULL * t * t / 2 + 50).div_euclid(100))","(self.way * ((self.out * t + 50) / 100), (self.up * t - self.fall * t * t + 50).div_euclid(100) + self.rise)")
sub("            // Water saved in the air is plain water, and falls: its splash was not saved.","            // Water or lava saved in the air is only that, and falls: its splash was not saved.")
# The strike
sub("""    /// A rock strikes the pond at column `x`, at or near row `y`: water at least two deep, and wide enough to
    /// stand a crown on. Rocks that land together make one splash.
    fn strike_pond(&mut self, x: i32, y: i32, next: &[Cell]) {
        let Some(y) = self.pond_top(x, y, next) else { return };
        if self.is_splashing(x, y) || [-2, 2].iter().any(|dx| self.pond_top(x + dx, y, next).is_none()) {
""","""    /// A rock strikes a pond, or a pool of lava, at column `x`, at or near row `y`: at least two deep, and wide
    /// enough to stand a crown on. Rocks that land together make one splash.
    fn strike_pond(&mut self, x: i32, y: i32, lava: bool, next: &[Cell]) {
        let Some(y) = self.pond_top(x, y, lava, next) else { return };
        if self.is_splashing(x, y) || [-2, 2].iter().any(|dx| self.pond_top(x + dx, y, lava, next).is_none()) {
""")
sub("""        let mut waiting = Vec::new();
        for sheet in 0..SPRAY_RING {
""","""        let mut waiting = Vec::new();
        if lava {
            waiting = Spray::all_molten(big);
            // A blob goes whole or not at all.
            waiting.retain(|spray| {
                let part = spray.mark / (SPRAY_ROWS * SPRAY_TICKS) - LAVA_CROWN;
                let foot = LAVA_BLOBS.get(part.max(0) as usize).filter(|_| part >= 0).map_or(spray.foot, |blob| blob.0);
                self.pond_top(x + foot, y, lava, next).is_some()
            });
        }
        for sheet in 0..if lava { 0 } else { SPRAY_RING } {
""")
sub("if (spray.foot != 0 || way == 1) && self.pond_top(x + spray.foot, y, next).is_some() {","if (spray.foot != 0 || way == 1) && self.pond_top(x + spray.foot, y, lava, next).is_some() {")
sub("""        waiting.sort_by_key(|spray| -spray.up);
""","""        if !lava {
            waiting.sort_by_key(|spray| -spray.up);
        }
""")
sub("self.splashes.push(Splash { x, y, beat: 0, big, sprung, waiting });","self.splashes.push(Splash { x, y, beat: 0, lava, big, dug: 0, sprung, waiting });")
sub("self.splashes.iter().any(|splash| !splash.sprung && (splash.x - x).abs() <= SPLASH_CALMS)","self.splashes.iter().any(|splash| !splash.lava && !splash.sprung && (splash.x - x).abs() <= SPLASH_CALMS)")
sub("""    fn pond_top(&self, x: i32, near: i32, cells: &[Cell]) -> Option<i32> {
        let still = |y: i32| is_still_water(self.cell_or_wall(x, y, cells));
""","""    fn pond_top(&self, x: i32, near: i32, lava: bool, cells: &[Cell]) -> Option<i32> {
        let still = |y: i32| is_still(self.cell_or_wall(x, y, cells), lava);
""")
# In the air
sub("a sheet of water holds together only if each cell of it moves whatever its neighbours have done.","a sheet of water holds together only if each cell of it moves whatever its neighbours have done.")
sub("        let is_ring = |cell: Cell| cell.age as i32 >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS;","        let is_ring = |cell: Cell| is_water_like(cell.kind) && cell.age as i32 >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS;")
sub("""            if is_mote(next[idx].kind) && next[idx].age > 0 && is_still_water(next[above]) && self.is_calmed(self.xy(idx).0) {
                next.swap(idx, above);
            }
""","""            if next[idx].age == 0 || !(is_mote(next[idx].kind) || is_pebble(next[idx])) {
                continue;
            }
            let x = self.xy(idx).0;
            // Out of lava the pebbles come up as well, or the pool closes over them and they show through it.
            if is_mote(next[idx].kind) && is_still_water(next[above]) && self.is_calmed(x) || is_still(next[above], true) && self.is_heaving(x) {
                next.swap(idx, above);
            }
""")
sub("self.splashes.iter().filter(|s| !s.sprung && s.beat >= SPLASH_LEVELS)","self.splashes.iter().filter(|s| !s.lava && !s.sprung && s.beat >= SPLASH_LEVELS)")
sub("""    /// The row of a pond's surface in a column, near a row, if it is two deep there.
""","""    /// Whether column `x` is part of a pool of lava a rock has just struck.
    fn is_heaving(&self, x: i32) -> bool {
        self.splashes.iter().any(|splash| splash.lava && (splash.x - x).abs() <= SPLASH_CALMS)
    }

    /// The row of a pond's surface in a column, near a row, if it is two deep there.
""")
sub("""        let Splash { x, y, beat, big, .. } = *splash;
        let flags = FLAG_AIRBORNE | if big { FLAG_BIG_SPLASH } else { 0 };
        let mut dug = beat * 11;
        let row = beat - RING_LATE;
        if (0..RING_LASTS.len() as i32).contains(&row) {
""","""        let Splash { x, y, beat, lava, big, .. } = *splash;
        let flags = FLAG_AIRBORNE | if big { FLAG_BIG_SPLASH } else { 0 };
        let mut dug = if lava { splash.dug } else { beat * 11 };
        let row = beat - RING_LATE;
        if !lava && (0..RING_LASTS.len() as i32).contains(&row) {
""")
sub("self.lift_splash((x, y), dug, (cx, cy), mark, flags | if way > 0 { FLAG_DRIFT_EAST } else { 0 }, next);","self.lift_splash((x, y), &SPLASH_BOWL, dug, (cx, cy), mark, flags | if way > 0 { FLAG_DRIFT_EAST } else { 0 }, next);")
sub("""        for spray in std::mem::take(&mut splash.waiting) {
            let t = beat - if spray.mark >= SPLASH_JET * SPRAY_ROWS * SPRAY_TICKS { SPLASH_JET_LATE } else { 0 };
            if t > 0 && spray.up <= SPLASH_PULL * t {
""","""        let bowl: &[i32] = if !lava { &SPLASH_BOWL } else if big { &LAVA_BIG_BOWL } else { &LAVA_BOWL };
        for spray in std::mem::take(&mut splash.waiting) {
            let t = beat - spray.late;
            if t > 0 && spray.up <= 2 * spray.fall * t {
""")
sub("""            if !self.lift_splash((x, y), dug, at, spray.mark + t, flags, next) {
                splash.waiting.push(spray);
            }
        }
    }
""","""            if !self.lift_splash((x, y), bowl, dug, at, spray.mark + t, flags, next) {
                splash.waiting.push(spray);
            }
        }
        splash.dug = dug;
    }
""")
sub("""    /// One cell of water out of the bowl round a strike, up to an open cell in the air.
    fn lift_splash(&self, strike: (i32, i32), dug: i32, to: (i32, i32), mark: i32, flags: u16, next: &mut [Cell]) -> bool {
        if !self.is_open(to.0, to.1, next) {
            return false;
        }
        for tries in 0..12 {
            let x = strike.0 + bowl_column(dug + tries);
            for y in strike.1 - 2..strike.1 + 8 {
                let cell = self.cell_or_wall(x, y, next);
                if is_still_water(cell) && is_still_water(self.cell_or_wall(x, y + 1, next)) {
""","""    /// One cell of water or lava out of the bowl round a strike, up to an open cell in the air.
    fn lift_splash(&self, strike: (i32, i32), bowl: &[i32], dug: i32, to: (i32, i32), mark: i32, flags: u16, next: &mut [Cell]) -> bool {
        if !self.is_open(to.0, to.1, next) {
            return false;
        }
        let lava = bowl != SPLASH_BOWL;
        for tries in 0..if lava { 24 } else { 12 } {
            let x = strike.0 + bowl_column(bowl, dug + tries);
            for y in strike.1 - 2..strike.1 + if lava { 11 } else { 8 } {
                let cell = self.cell_or_wall(x, y, next);
                if is_still(cell, lava) && is_still(self.cell_or_wall(x, y + 1, next), lava) {
""")
sub("    /// One cell of water on its way up or down. It goes past what the shower has in the air, and comes down on\n    /// anything else.","    /// One cell of a splash on its way up or down. It goes past what the shower has in the air, and comes down on\n    /// anything else.")
sub("""        next.swap(idx, to);
        if lands {
            self.land_water(to, next);
        }
    }
""","""        next.swap(idx, to);
        if lands && next[to].kind == Material::Lava as u8 {
            self.land_lava(to, next);
        } else if lands {
            self.land_water(to, next);
        }
    }

    /// Thrown lava is down. In the pool it is lava again, and anywhere else a skin of rock closes over it: so a
    /// splash sets fire to nothing round the pool.
    fn land_lava(&self, idx: usize, next: &mut [Cell]) {
        let (x, mut y) = self.xy(idx);
        let mut rests = idx;
        loop {
            y += 1;
            let there = self.cell_or_wall(x, y, next);
            if self.is_open(x, y, next) {
                rests = self.idx(x as u32, y as u32);
            } else if is_still(there, true) {
                break;
            } else if !(lies_loose(there) || is_airborne(there) || there.kind == Material::Meteor as u8) {
                next[idx] = Cell::new(Material::Stone as u8, next[idx].variant, 0);
                next[idx].flags = FLAG_SCORCHED;
                return;
            }
        }
        let part = next[idx].age as i32 / (SPRAY_ROWS * SPRAY_TICKS);
        next[idx].age = 0;
        next[idx].flags &= !(FLAG_AIRBORNE | FLAG_DRIFT_EAST | FLAG_BIG_SPLASH);
        if (LAVA_CROWN..LAVA_BIG_BLOB).contains(&part) {
            next[idx].flags |= FLAG_LUMP;
        }
        // Straight down, or it hangs over the hole it left: lava falls slowly.
        next.swap(idx, rests);
    }
""")
# Rules that read lava
sub("is_hot(other.kind)\n                            ||","is_hot(other)\n                            ||")
s=s.replace("is_hot(old[nidx].kind)","is_hot(old[nidx])"); sub("relights && is_hot(other.kind)","relights && is_hot(other)")
sub("""fn is_hot(kind: u8) -> bool {
    kind == Material::Fire as u8 || kind == Material::Lava as u8 || kind == Material::Meteor as u8
}""","""/// Lava in the air touches nothing: its splash would light the garden round the pool.
fn is_hot(cell: Cell) -> bool {
    cell.kind == Material::Fire as u8 || cell.kind == Material::Lava as u8 && !is_airborne(cell) || cell.kind == Material::Meteor as u8
}""")
sub("""                x if x == Material::Lava as u8 => {
                    let mut cooling = 0;
""","""                x if x == Material::Lava as u8 && !is_airborne(cell) => {
                    let mut cooling = 0;
""")
sub("if !is_moonwater && other.kind == Material::Lava as u8 {","if !is_moonwater && other.kind == Material::Lava as u8 && !is_airborne(other) {")
sub("""    fn update_lava(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if self.tick_count % 4 >= 2 {
            return;
        }
        let (x, y) = self.xy(idx);
""","""    fn update_lava(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        // `throw_splash` moves what is in the air.
        if self.tick_count % 4 >= 2 || is_airborne(cell) || is_airborne(next[idx]) {
            return;
        }
        let (x, y) = self.xy(idx);
        if cell.flags & FLAG_LUMP != 0 && next[idx].kind == Material::Lava as u8 {
            if cell.age < LUMP_HOLDS + LUMP_VARIES * cell.variant as u16 {
                self.try_move(idx, x, y + 1, cell, old, next, true);
                return;
            }
            next[idx].flags &= !FLAG_LUMP;
        }
""")
sub("""            // Nor is a splash: it falls through, and the water it meets goes round it.""","""            // Nor is a splash: it falls through, and the water or lava it meets goes round it.""")
sub("""            if is_water_like(under) {
                self.strike_pond(x, y + 1, next);
            }
""","""            if is_water_like(under) || under == Material::Lava as u8 {
                self.strike_pond(x, y + 1, under == Material::Lava as u8, next);
            }
""")
sub("self.strike_pond(rock_x, y, next);","self.strike_pond(rock_x, y, false, next);")
sub("""/// Water a meteor threw up, still in the air.
fn is_airborne(cell: Cell) -> bool {
    is_water_like(cell.kind) && cell.flags & FLAG_AIRBORNE != 0
}

fn is_still_water(cell: Cell) -> bool {
    is_water_like(cell.kind) && !is_airborne(cell)
}
""","""/// Water or lava a meteor threw up, still in the air.
fn is_airborne(cell: Cell) -> bool {
    (is_water_like(cell.kind) || cell.kind == Material::Lava as u8) && cell.flags & FLAG_AIRBORNE != 0
}

fn is_still_water(cell: Cell) -> bool {
    is_still(cell, false)
}

/// Lava, or else water, that is not in the air.
fn is_still(cell: Cell, lava: bool) -> bool {
    (if lava { cell.kind == Material::Lava as u8 } else { is_water_like(cell.kind) }) && !is_airborne(cell)
}

/// The cells of a round blob, a row at a time from the top left: how far across and down from its middle. The
/// size is its width squared, near enough, and one of the form 4n + 2 has its middle between cells.
fn lump_cell(size: i32, nth: i32) -> Option<(i32, i32)> {
    let odd = if size % 4 == 2 { 1 } else { 0 };
    let mut left = nth;
    for dy in -3..=3 {
        for dx in -3..=3 {
            if (2 * dx + odd) * (2 * dx + odd) + (2 * dy + odd) * (2 * dy + odd) <= size {
                if left == 0 {
                    return Some((dx, dy));
                }
                left -= 1;
            }
        }
    }
    None
}

fn lump_cells(size: i32) -> i32 {
    (0..).take_while(|&nth| lump_cell(size, nth).is_some()).count() as i32
}
""")
sub("""/// What a splash is dug from under and thrown past: water, the falling rocks and what they burn and scatter.
fn gives_way(cell: Cell) -> bool {
    lies_loose(cell) || is_water_like(cell.kind) || cell.kind == Material::Meteor as u8
}
""","""/// What a splash is dug from under and thrown past: water and lava, the falling rocks and what they burn and
/// scatter.
fn gives_way(cell: Cell) -> bool {
    lies_loose(cell) || is_water_like(cell.kind) || cell.kind == Material::Lava as u8 || cell.kind == Material::Meteor as u8
}
""")
sub("""fn bowl_column(dug: i32) -> i32 {
    let mut left = dug % SPLASH_BOWL.iter().map(|reach| 2 * reach + 1).sum::<i32>();
    for reach in SPLASH_BOWL {
""","""fn bowl_column(bowl: &[i32], dug: i32) -> i32 {
    let mut left = dug % bowl.iter().map(|reach| 2 * reach + 1).sum::<i32>();
    for &reach in bowl {
""")
open(F,"w").write(s)

# Second pass: a lump holds together only if all of it is lifted off the board, moved and set down again.
s=open(F).read()
sub("""        let thrown: Vec<usize> = (0..next.len()).filter(|&idx| is_airborne(next[idx])).collect();
        let is_ring = |cell: Cell| is_water_like(cell.kind) && cell.age as i32 >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS;
""","""        self.fly_lava(next);
        let thrown: Vec<usize> = (0..next.len()).filter(|&idx| is_water_like(next[idx].kind) && is_airborne(next[idx])).collect();
        let is_ring = |cell: Cell| cell.age as i32 >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS;
""")
sub("""        if lands && next[to].kind == Material::Lava as u8 {
            self.land_lava(to, next);
        } else if lands {
            self.land_water(to, next);
        }
    }

    /// Thrown lava is down.""","""        if lands {
            self.land_water(to, next);
        }
    }

    /// All the lava in the air moves on. It is lifted off the board, moved and set down again, and each cell goes
    /// where its place in the splash says: moved past each other one at a time, as water is, the cells of a blob
    /// smear it out.
    fn fly_lava(&self, next: &mut [Cell]) {
        let lava = Material::Lava as u8;
        let lifted: Vec<(usize, Cell)> =
            (0..next.len()).rev().filter(|&idx| next[idx].kind == lava && is_airborne(next[idx])).map(|idx| (idx, next[idx])).collect();
        for &(idx, _) in &lifted {
            next[idx] = Cell::empty();
        }
        for &(idx, cell) in &lifted {
            let (x, y) = self.xy(idx);
            let t = cell.age as i32 % SPRAY_TICKS;
            let spray = Spray::of(cell);
            let (out, up) = spray.at(t);
            let due = |splash: &&Splash| splash.lava && splash.beat == t + spray.late;
            let from = self.splashes.iter().filter(due).min_by_key(|splash| (splash.x + spray.foot + out - x).abs());
            let (dx, dy) = from.map_or((0, 0), |splash| (splash.x + spray.foot + out - x, splash.y - up - y));
            let steps = dx.abs().max(dy.abs());
            let mut to = self.has_room(x, y, idx, next).then_some(idx);
            let mut lands = from.is_none() || t >= SPRAY_TICKS - 2;
            for step in 1..=steps {
                let nx = x + (2 * dx * step + steps).div_euclid(2 * steps);
                let ny = y + (2 * dy * step + steps).div_euclid(2 * steps);
                let there = self.cell_or_wall(nx, ny, next);
                if self.has_room(nx, ny, idx, next) {
                    to = Some(self.idx(nx as u32, ny as u32));
                } else if !(is_airborne(there) || there.kind == Material::Meteor as u8 || lies_loose(there) && (dy < 0 || !is_pebble(there))) {
                    lands = true;
                    break;
                }
            }
            // Another cell of the splash can be where it was already. As many were lifted as are set down, so one
            // of the places they left is free.
            let to = to.or_else(|| lifted.iter().map(|&(left, _)| left).find(|&left| next[left].is_empty())).unwrap_or(idx);
            if is_mote(next[to].kind) {
                next[idx] = next[to];
            }
            next[to] = cell;
            if lands {
                self.land_lava(to, next);
            }
        }
    }

    /// Whether thrown lava can be set down in a cell. It swallows flame and sparks, and a mote it meets goes where
    /// it came from.
    fn has_room(&self, x: i32, y: i32, from: usize, next: &[Cell]) -> bool {
        let kind = self.cell_or_wall(x, y, next).kind;
        self.is_open(x, y, next) || kind == Material::Fire as u8 || kind == Material::Spark as u8 || is_mote(kind) && next[from].is_empty()
    }

    /// Thrown lava is down.""")
sub("""        let make = if cell.kind == Material::Lava as u8 { Self::molten } else { Self::new };""","""        let make = if cell.kind == Material::Lava as u8 { Self::molten } else { Self::new };""")
open(F,"w").write(s)

# Nothing goes up before its time: the top of a blob starts above the pool, and would.
s=open(F).read()
sub("""            let t = beat - spray.late;
            if t > 0 && spray.up <= 2 * spray.fall * t {
                continue; // It would be coming down by now.
            }
            let (out, up) = spray.at(t.max(0));
""","""            let t = beat - spray.late;
            if t < 1 {
                splash.waiting.push(spray);
                continue;
            }
            if spray.up <= 2 * spray.fall * t {
                continue; // It would be coming down by now.
            }
            let (out, up) = spray.at(t);
""")
open(F,"w").write(s)

s=open(F).read()
sub("""            // Another cell of the splash can be where it was already. As many were lifted as are set down, so one
            // of the places they left is free.
            let to = to.or_else(|| lifted.iter().map(|&(left, _)| left).find(|&left| next[left].is_empty())).unwrap_or(idx);
""","""            // Another cell of the splash can be there already, and where it was. As many were lifted as are set
            // down, so some place they left is free: the nearest, and next tick it is where it should be.
            let free = |&left: &usize| next[left].is_empty();
            let far = |&left: &usize| (self.xy(left).0 - x).abs() + (self.xy(left).1 - y).abs();
            let to = to.or_else(|| lifted.iter().map(|&(left, _)| left).filter(free).min_by_key(far)).unwrap_or(idx);
""")
sub("""        let part = next[idx].age as i32 / (SPRAY_ROWS * SPRAY_TICKS);
        next[idx].age = 0;
        next[idx].flags &= !(FLAG_AIRBORNE | FLAG_DRIFT_EAST | FLAG_BIG_SPLASH);
        if (LAVA_CROWN..LAVA_BIG_BLOB).contains(&part) {
            next[idx].flags |= FLAG_LUMP;
        }
""","""        let place = next[idx].age as i32 / SPRAY_TICKS;
        next[idx].age = 0;
        next[idx].flags &= !(FLAG_AIRBORNE | FLAG_DRIFT_EAST | FLAG_BIG_SPLASH);
        // The head of a blob, not its string, which would stand on end.
        let blob = LAVA_BLOBS.get((place / SPRAY_ROWS - LAVA_CROWN) as usize);
        if blob.is_some_and(|blob| lump_cell(blob.3, place % SPRAY_ROWS).is_some()) {
            next[idx].flags |= FLAG_LUMP;
        }
""")
open(F,"w").write(s)

# A splash fits its pool.
s=open(F).read()
sub("""/// How thickly it falls back (`SPLASH_FALL`): the blobs a little faster than the rest.""","""/// These two blobs may clear the banks. The rest leans out only as far as this many cells inside them, or a
/// shower turned a third of a small pool to rock round it.
const LAVA_STRAYS: [i32; 2] = [LAVA_CROWN + 2, LAVA_CROWN + 3];
const LAVA_KEEPS: i32 = 2;
/// How thickly it falls back (`SPLASH_FALL`): the blobs a little faster than the rest.""")
sub("""/// of lava, whether a whole shower struck it, how much of it has gone up, whether a wellspring is on the board,
/// and what is still to go up, first come first.
""","""/// of lava and how far that runs to the west and east, whether a whole shower struck it, how much of it has gone
/// up, whether a wellspring is on the board, and what is still to go up, first come first.
""")
sub("""    lava: bool,
    big: bool,
    dug: i32,
""","""    lava: bool,
    reach: [i32; 2],
    big: bool,
    dug: i32,
""")
sub("""impl Universe {
    pub fn new(""","""impl Splash {
    /// A cell of lava, leaning out only as far as its pool goes.
    fn fit(&self, spray: Spray) -> Spray {
        let part = spray.mark / (SPRAY_ROWS * SPRAY_TICKS);
        if !self.lava || LAVA_STRAYS.contains(&part) {
            return spray;
        }
        let tip = Spray::molten(part, 0, self.big, spray.way);
        let lands = tip.out * (tip.up / tip.fall) / 100;
        let room = (self.reach[(spray.way > 0) as usize] - tip.foot.abs() - LAVA_KEEPS).max(0);
        Spray { out: if lands > room { spray.out * room / lands } else { spray.out }, ..spray }
    }
}

impl Universe {
    pub fn new(""")
sub("""        self.splashes.push(Splash { x, y, beat: 0, lava, big, dug: 0, sprung, waiting });""","""        let reach = [-1, 1].map(|way| (1..SPLASH_CALMS).take_while(|off| self.pond_top(x + way * off, y, lava, next).is_some()).count() as i32);
        let mut splash = Splash { x, y, beat: 0, lava, reach, big, dug: 0, sprung, waiting: Vec::new() };
        splash.waiting = waiting.into_iter().map(|spray| splash.fit(spray)).collect();
        self.splashes.push(splash);""")
sub("""            let (out, up) = spray.at(t);
            let due = |splash: &&Splash| splash.lava && splash.beat == t + spray.late;
            let from = self.splashes.iter().filter(due).min_by_key(|splash| (splash.x + spray.foot + out - x).abs());
            let (dx, dy) = from.map_or((0, 0), |splash| (splash.x + spray.foot + out - x, splash.y - up - y));
""","""            let due = |splash: &&Splash| splash.lava && splash.beat == t + spray.late;
            let place = |splash: &Splash| {
                let (out, up) = splash.fit(spray).at(t);
                (splash.x + spray.foot + out - x, splash.y - up - y)
            };
            let from = self.splashes.iter().filter(due).map(place).min_by_key(|(dx, _)| dx.abs());
            let (dx, dy) = from.unwrap_or((0, 0));
""")
open(F,"w").write(s)

# What comes down inside the pool is lava, bare bed or not; only a lone pebble floats.
s=open(F).read()
sub("""            // Out of lava the pebbles come up as well, or the pool closes over them and they show through it.
            if is_mote(next[idx].kind) && is_still_water(next[above]) && self.is_calmed(x) || is_still(next[above], true) && self.is_heaving(x) {
                next.swap(idx, above);
            }
""","""            // Out of lava the pebbles come up as well, or the pool closes over them and they show through it. Only
            // a lone one: a floor or a ledge is new stone too, for its first ten seconds.
            let lone = is_mote(next[idx].kind) || self.is_lone(idx, next);
            if is_mote(next[idx].kind) && is_still_water(next[above]) && self.is_calmed(x) || lone && is_still(next[above], true) && self.is_heaving(x) {
                next.swap(idx, above);
            }
""")
sub("""    /// Whether column `x` is part of a pool of lava a rock has just struck.
""","""    /// Whether a stone has no more than one other beside it.
    fn is_lone(&self, idx: usize, next: &[Cell]) -> bool {
        let (x, y) = self.xy(idx);
        self.neighbor_indices(x, y).into_iter().filter(|&nidx| next[nidx].kind == Material::Stone as u8).count() < 2
    }

    /// Whether column `x` is part of a pool of lava a rock has just struck.
""")
sub("""            let from = self.splashes.iter().filter(due).map(place).min_by_key(|(dx, _)| dx.abs());
            let (dx, dy) = from.unwrap_or((0, 0));
""","""            let from = self.splashes.iter().filter(due).min_by_key(|splash| place(splash).0.abs());
            let (dx, dy) = from.map_or((0, 0), place);
""")
sub("""            if lands {
                self.land_lava(to, next);
            }
""","""            if lands {
                self.land_lava(to, from, next);
            }
""")
sub("""    /// Thrown lava is down. In the pool it is lava again, and anywhere else a skin of rock closes over it: so a
    /// splash sets fire to nothing round the pool.
    fn land_lava(&self, idx: usize, next: &mut [Cell]) {
""","""    /// Thrown lava is down. In the pool it is lava again, even where the splash has bared the bed, and anywhere
    /// else a skin of rock closes over it: so a splash sets fire to nothing round the pool.
    fn land_lava(&self, idx: usize, from: Option<&Splash>, next: &mut [Cell]) {
""")
sub("""            } else if is_still(there, true) {
                break;
            } else if""","""            } else if is_still(there, true) || from.is_some_and(|splash| splash.holds(x, y)) {
                break;
            } else if""")
sub("""impl Splash {
""","""impl Splash {
    /// Whether a cell is in the pool, between its banks and no higher than it stood.
    fn holds(&self, x: i32, y: i32) -> bool {
        y >= self.y && (-self.reach[0]..=self.reach[1]).contains(&(x - self.x))
    }

""")
open(F,"w").write(s)

# At the edge of the pool it lies no higher than the pool stood.
s=open(F).read()
sub("""const LAVA_KEEPS: i32 = 2;
""","""const LAVA_KEEPS: i32 = 2;
/// This close to a bank it lies no higher than the pool stood, or it leans on what grows there and lights it.
const LAVA_EDGE: i32 = 9;
""")
sub("""        // Straight down, or it hangs over the hole it left: lava falls slowly.
        next.swap(idx, rests);
""","""        // Straight down, or it hangs over the hole it left: lava falls slowly.
        next.swap(idx, rests);
        let Some(splash) = from else { return };
        let (mut x, mut y) = self.xy(rests);
        let way = (splash.x - x).signum();
        let reach = splash.reach[(way < 0) as usize];
        while y < splash.y && (x - splash.x).abs() > reach - LAVA_EDGE && x != splash.x {
            x += way;
            y = self.lowest_open(x, splash.y, next);
        }
        if self.is_open(x, y, next) {
            next.swap(rests, self.idx(x as u32, y as u32));
        }
""")
open(F,"w").write(s)

# It never stands up in a spire, and a pebble is not the end of a pool.
s=open(F).read()
sub("""/// This close to a bank it lies no higher than the pool stood, or it leans on what grows there and lights it.
const LAVA_EDGE: i32 = 9;
""","""/// It heaps up no higher than this over where the pool stood, and this close to a bank not at all, or it leans on
/// what grows there and lights it.
const LAVA_HEAP: i32 = 4;
const LAVA_EDGE: i32 = 9;
/// Fewer columns than this without lava are something lying in the pool, and not its bank.
const LAVA_GAP: i32 = 3;
""")
sub("""        let reach = [-1, 1].map(|way| (1..SPLASH_CALMS).take_while(|off| self.pond_top(x + way * off, y, lava, next).is_some()).count() as i32);
""","""        let reach = [-1, 1].map(|way| {
            (1..SPLASH_CALMS).fold(0, |reach, off| {
                let goes_on = off - reach <= LAVA_GAP && self.pond_top(x + way * off, y, lava, next).is_some();
                if goes_on { off } else { reach }
            })
        });
""")
sub("""        let Some(splash) = from else { return };
        let (mut x, mut y) = self.xy(rests);
        let way = (splash.x - x).signum();
        let reach = splash.reach[(way < 0) as usize];
        while y < splash.y && (x - splash.x).abs() > reach - LAVA_EDGE && x != splash.x {
            x += way;
            y = self.lowest_open(x, splash.y, next);
        }
        if self.is_open(x, y, next) {
            next.swap(rests, self.idx(x as u32, y as u32));
        }
""","""        let Some(splash) = from else { return };
        let (x, y) = self.xy(rests);
        let above = |x: i32, y: i32| splash.y - splash.heap(x) - y;
        if above(x, y) <= 0 {
            return;
        }
        // To the nearest column with room, or if there is none the lowest.
        let mut best = (above(x, y), x, y);
        for off in 1..splash.reach[0] + splash.reach[1] + 1 {
            for cx in [x + off, x - off] {
                let cy = self.lowest_open(cx, splash.y, next);
                if best.0 > 0 && splash.holds(cx, splash.y) && self.is_open(cx, cy, next) && above(cx, cy) < best.0 {
                    best = (above(cx, cy), cx, cy);
                }
            }
        }
        next.swap(rests, self.idx(best.1 as u32, best.2 as u32));
""")
sub("""    /// A cell of lava, leaning out only as far as its pool goes.""","""    /// How high the lava may heap up in a column, over where the pool stood.
    fn heap(&self, x: i32) -> i32 {
        let off = x - self.x;
        if off - LAVA_EDGE < -self.reach[0] || off + LAVA_EDGE > self.reach[1] { 0 } else { LAVA_HEAP }
    }

    /// A cell of lava, leaning out only as far as its pool goes.""")
open(F,"w").write(s)
