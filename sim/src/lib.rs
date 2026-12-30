use std::mem::size_of;
use std::slice;

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Material {
    Empty = 0,
    Wall = 1,
    Sand = 2,
    Water = 3,
    Smoke = 4,
    Soil = 5,
    Fire = 6,
    Wood = 7,
    Lava = 8,
    Stone = 9,
    Moss = 10,
    Seed = 11,
    Fungus = 12,
    Oil = 13,
    Ice = 14,
    Steam = 15,
    Stardust = 16,
    Meteor = 17,
    Moonwater = 18,
    Flower = 19,
    Glass = 20,
    Ember = 21,
    Pollen = 22,
    Stem = 23,
    Rocket = 24,
    Wellspring = 25,
    Spark = 26,
}

/// Eight compass directions; a spark's variant indexes its birth direction.
const SPARK_DIRS: [(i32, i32); 8] = [
    (0, -1),
    (1, -1),
    (1, 0),
    (1, 1),
    (0, 1),
    (-1, 1),
    (-1, 0),
    (-1, -1),
];

/// The directions a burning sheened slick throws its sparks: up and the two upper diagonals,
/// so a burning sheen fountains like a firework instead of throwing into its own pool.
const SHEEN_SPARK_DIRS: [usize; 3] = [7, 0, 1];

/// One unsheened oil cell beside a sheened one takes the sheen in this many ticks, on average.
const SHEEN_SPREAD: u32 = 16;

/// SPARK_DIRS index for straight down, used by trail sparks shed in flight. A meteor's trail
/// also flings them one step either side of it (`leave_meteor_trail`).
const SPARK_DOWN: u8 = 4;

const FLAG_WET: u16 = 1 << 0;
const FLAG_ROOTED: u16 = 1 << 1;
const FLAG_COSMIC: u16 = 1 << 2;
const FLAG_FROZEN: u16 = 1 << 3;
const FLAG_SCORCHED: u16 = 1 << 4;
/// Stone that was laid down as sediment rather than cooled from lava. It is the only way the
/// renderer can tell the two rocks apart, so it has to survive a save: `FLAG_MASK` is what
/// `load_cells` keeps, and a flag missing from it is silently stripped on every reload —
/// which is exactly when the slow world runs.
const FLAG_BEDDED: u16 = 1 << 5;
/// A seed a flower set from pollen, still gliding away from it on the breeze
/// (`glide_seed`), and the way it is gliding. Kept by `FLAG_MASK`, so a seed saved mid-glide
/// keeps gliding instead of dropping where it hung.
const FLAG_WINDBORNE: u16 = 1 << 6;
const FLAG_DRIFT_EAST: u16 = 1 << 7;
const FLAG_MASK: u16 = FLAG_WET
    | FLAG_ROOTED
    | FLAG_COSMIC
    | FLAG_FROZEN
    | FLAG_SCORCHED
    | FLAG_BEDDED
    | FLAG_WINDBORNE
    | FLAG_DRIFT_EAST;

/// Canonical face order around a cell, walked identically by petal opening and
/// pollen release in both engines. **Cardinals first, then diagonals**: a head that
/// fills its sides before its corners is rounder at every stage of opening, and the
/// renderer can tell a crown from a bud as soon as the first petal lands. Opening
/// diagonally first left a one-petal bloom rendering as two separate buds.
const FACE_OFFSETS: [(i32, i32); 8] = [
    (0, -1),
    (-1, 0),
    (1, 0),
    (0, 1),
    (-1, -1),
    (1, -1),
    (-1, 1),
    (1, 1),
];

/// Moisture lost per cell as water soaks down through a seed bed.
const SEED_SOAK_LOSS: u16 = 20;

/// A seed will not germinate this close to an existing plant. Without it every cell of a
/// watered bed sprouts and the meadow becomes one solid wall of blooms with no silhouette.
/// It keeps stalks at least seven apart. A head is wider than that (up to 13 cells), so
/// neighbours take turns to open instead (`HEAD_REACH_X`).
const PLANT_SPACING: i32 = 6;
/// A bud waits while another head is open this close: a head reaches six cells either side of its
/// stalk and stands 11 tall, so two heads open at once stand at least 13 apart. In a bed at the
/// closest spacing every other plant opens, and the rest open as those shed: a garden in two waves,
/// each of big heads (`docs/decisions/0024-big-heads.md`).
const HEAD_REACH_X: i32 = 12;
const HEAD_REACH_Y: i32 = 10;
/// A sprouting stalk's height budget. Each segment costs 55, so 365 is seven cells; a
/// seed's variant adds up to three more and a cosmic one one more (`STEM_BUDGET_MAX`).
const STEM_BUDGET: u16 = 365;
const STEM_BUDGET_MAX: u16 = STEM_BUDGET + 4 * 55;
/// Leaves grow at every third segment of a stalk, counted from its base (segment 0)...
const LEAF_EVERY: i32 = 3;
/// ...and up to this segment they are two cells long, so segments 1 and 4 carry long leaves.
const LEAF_LONG_UP_TO: i32 = 4;
/// How far down a stalk `unfurl_leaf` counts; the tallest stalk is 11.
const LEAF_SCAN: i32 = 16;

/// Per-plant bloom silhouettes, chosen by `variant & 7` exactly as the renderer picks the
/// plant's hue and tones: `HEAD_ART` in `app/src/rendering/shapeLanguage.ts` draws each head as a
/// grid, and `renderer:probe` holds these offsets to it cell for cell. Offsets are relative to the
/// crown, the cell on the stalk's tip, which is the bottom of every head, so no petal opens beside
/// the stalk where leaves grow. Petals open breadth-first from the crown: a head opens outward and
/// every petal touches one already open, so a half-open bloom is never a scatter of cells.
///
/// Heads are up to 13 cells across and 11 tall, because a head of 3 to 7 cells reads as a blob of
/// one colour: at this size a species has room for a rim, gaps and a centre. Lined up at the crown,
/// no two outlines share more than 71% of their cells (cornflower and tulip).
const BLOOM_SHAPES: [&[(i32, i32)]; 8] = [
    // 0 Cornflower: a ragged ball of florets on a green scaly cup.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (-1, -8), (1, -8), (-2, -7), (2, -7), (-3, -6), (3, -6), (-4, -5), (4, -5), (-1, -9), (-2, -8), (1, -9), (2, -8), (-3, -7), (3, -7), (-4, -6), (4, -6), (-5, -5), (5, -5), (-3, -8), (3, -8), (-4, -7), (4, -7), (-3, -9), (-4, -8), (3, -9), (4, -8), (-5, -7), (5, -7)],
    // 1 Poppy: a wide low bowl, a dark heart round a green seed capsule.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (-2, 0), (2, 0), (0, -3), (-1, -2), (1, -2), (-2, -1), (2, -1), (-3, 0), (3, 0), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (-3, -1), (3, -1), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (-3, -2), (3, -2), (-4, -1), (4, -1), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (-4, -2), (4, -2), (-3, -4), (3, -4), (-4, -3), (4, -3), (-5, -2), (5, -2), (-4, -4), (4, -4), (-5, -3), (5, -3), (-4, -5), (-5, -4), (4, -5), (5, -4), (-6, -3), (6, -3), (-5, -5), (-6, -4), (5, -5), (6, -4), (-5, -6), (-6, -5), (5, -6), (6, -5), (-6, -6), (6, -6)],
    // 2 Daisy: a star of thin white rays with gaps, a gold eye.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (0, -4), (-1, -3), (1, -3), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (-4, -3), (-3, -2), (4, -3), (3, -2), (0, -8), (-1, -7), (1, -7), (-3, -5), (3, -5), (-4, -4), (4, -4), (-4, -2), (4, -2), (-1, -8), (1, -8), (-3, -6), (-4, -5), (3, -6), (4, -5), (-5, -4), (5, -4), (-5, -2), (-4, -1), (5, -2), (4, -1), (-4, -6), (4, -6), (-6, -4), (6, -4), (-4, -7), (-5, -6), (4, -7), (5, -6)],
    // 3 Sunflower: the biggest, a seeded disc in a ring of rays.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (-2, -1), (2, -1), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (-3, -1), (3, -1), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (-3, -2), (3, -2), (-4, -1), (-3, 0), (4, -1), (3, 0), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (-4, -2), (4, -2), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (-4, -3), (4, -3), (-5, -2), (5, -2), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (-5, -3), (5, -3), (0, -9), (-1, -8), (1, -8), (-2, -7), (2, -7), (-3, -6), (3, -6), (-4, -5), (4, -5), (-5, -4), (5, -4), (-6, -3), (6, -3), (-1, -9), (1, -9), (-2, -8), (2, -8), (-3, -7), (3, -7), (-4, -6), (4, -6), (-5, -5), (5, -5), (-1, -10), (-2, -9), (1, -10), (2, -9), (-3, -8), (3, -8), (-4, -7), (4, -7), (-5, -6), (5, -6), (-6, -5), (6, -5), (-3, -9), (3, -9), (-4, -8), (4, -8), (-5, -7), (5, -7), (-3, -10), (-4, -9), (3, -10), (4, -9), (-5, -8), (5, -8), (-6, -7), (6, -7)],
    // 4 Tulip: a tall cup with three pointed lips.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (-2, -1), (2, -1), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (-3, -2), (3, -2), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (-4, -3), (4, -3), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (-3, -6), (3, -6), (-4, -5), (4, -5), (-3, -7), (-4, -6), (3, -7), (4, -6), (-4, -7), (4, -7), (-4, -8), (4, -8)],
    // 5 Lavender: a tall narrow spike of florets.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (0, -5), (-1, -4), (1, -4), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (0, -7), (-1, -6), (1, -6), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (0, -9), (0, -10), (-1, -9), (1, -9)],
    // 6 Bluebell: a scape that arches over, bells hanging off it.
    &[(0, -1), (0, -2), (0, -3), (0, -4), (1, -3), (0, -5), (2, -3), (0, -6), (2, -2), (0, -7), (-1, -6), (3, -2), (2, -1), (0, -8), (-2, -6), (4, -2), (3, -1), (2, 0), (0, -9), (-2, -5), (4, -1), (1, -9), (-3, -5), (-2, -4), (4, 0), (1, -10), (-4, -5), (-3, -4), (-2, -3), (2, -10), (-4, -4), (3, -10), (-4, -3), (4, -10), (4, -9), (4, -8), (3, -8), (5, -8), (4, -7), (3, -7), (5, -7), (3, -6), (5, -6)],
    // 7 Cosmos: broad petals with open gaps between, round a gold centre.
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (-2, 0), (2, 0), (0, -3), (-1, -2), (1, -2), (-2, -1), (2, -1), (0, -4), (-1, -3), (1, -3), (0, -5), (-1, -4), (1, -4), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (0, -9), (-1, -8), (1, -8), (-3, -6), (3, -6), (-4, -5), (4, -5), (-5, -4), (-4, -3), (5, -4), (4, -3), (0, -10), (-1, -9), (1, -9), (-4, -6), (4, -6), (-5, -5), (5, -5), (-6, -4), (-5, -3), (6, -4), (5, -3), (-1, -10), (1, -10), (-2, -9), (2, -9), (-4, -7), (-5, -6), (4, -7), (5, -6), (-6, -3), (-5, -2), (6, -3), (5, -2), (-2, -10), (2, -10), (-5, -7), (-6, -6), (5, -7), (6, -6), (-5, -8), (-6, -7), (5, -8), (6, -7)],
];

/// How many petals dry on the stalk as a flower's seed head, by species: the first this many in
/// `BLOOM_SHAPES`, which are the ones nearest the crown. A sunflower keeps a wide disc and a lavender a
/// spike; a crown alone is one cell, too small to show seeds leaving it
/// (`docs/decisions/0040-seeds-flung.md`).
const SEED_HEADS: [usize; 8] = [6, 6, 6, 11, 6, 12, 5, 6];

/// A bloom runs on a slower clock than the rest of the life materials: it loses
/// energy once every this many ticks instead of every tick. The old bloom carried
/// 90 energy at 1/tick — about four and a half seconds of life — which is why an
/// untended flower emitted one or two pollen motes at most and then sat inert
/// forever. Slowing the clock buys a watchable open → dust → wilt arc while
/// keeping a bloom's energy under 255, which is what the scene-import clamp in
/// `load_cells` holds every material but a stalk to.
const BLOOM_CLOCK: u16 = 8;
const BLOOM_ENERGY: u16 = 250;
const BLOOM_ENERGY_COSMIC: u16 = 255;
/// The crown only unfurls petals down to this reserve, so a head is bounded by budget as well as by
/// its silhouette. The budget must cover the largest shape (the sunflower's 109 petals at
/// `PETAL_COST`) *plus* what the crown drains while it opens (one every `BLOOM_CLOCK` ticks, and a
/// petal opens about one tick in three) and any pollen it puffs meanwhile, or the biggest blooms
/// stall half-open: on a lone stalk the sunflower opens 90 of its 110 cells at a reserve of 100. At
/// 40, the pollen reserve under which a bloom is spent anyway, every head opens whole, the
/// sunflower in about 15 s. A bud waiting its turn drains nothing (`is_waiting_bud`).
const CROWN_RESERVE: u16 = 40;
const PETAL_ENERGY: u16 = 150;
const PETAL_COST: u16 = 1;
/// Below this a bloom is spent: no more pollen, and petals may start to let go.
const POLLEN_RESERVE: u16 = 40;
const POLLEN_COST: u16 = 15;
/// A head holds its petals this long: a watered bed is in full bloom for about three minutes and
/// bare by four (`docs/decisions/0025-garden-pacing.md`). It is also when a crown counts as a spent
/// seed head.
const PETAL_SHED_AGE: u16 = 3600;
/// Heat that shows. Water's energy is its temperature and ice's energy is its warmth
/// (`docs/decisions/0012-water-is-temperature.md`), so a flame warms a pool and melts the ice
/// beside it. Each rule below, and steam's heat in the ice arm, was measured out against the
/// others. Lava radiating heat across a gap is not one of them: poured lava thins to a film, and it
/// moved nothing.
///
/// What a water cell takes from each water neighbour each tick, `(theirs - its) / HEAT_SHARE`, in
/// `share_heat`, so the flows cancel and heat is conserved. 8 is the fastest that cannot overshoot
/// with eight neighbours; 16 halves the spread.
const HEAT_SHARE: i32 = 8;

/// The energy of water that stardust has turned to moonwater. What a cell marked `FLAG_INK` holds above
/// this is ink: the violet it has still to give the water round it (`sink_ink`). Painted moonwater is
/// never marked, and never spreads.
const MOONWATER_CHARGED: u16 = 130;
/// Energy stops at 255 in a save, so ink stops here.
const INK_HOLDS: u16 = 125;
/// A wisp starts in one column of every `INK_APART`. Dust lands on a whole patch of water at once, and
/// a wisp under every grain sinks as one solid block. This sets how violet a dab turns a pond: a grain
/// gives nothing more once the water round it is violet, so at 7 a dab started two or three wisps.
const INK_APART: u32 = 3;
/// Ink given to start a wisp, less `INK_VARIES` for each step of the water's variant, so that no two
/// wisps reach the same depth. Wisps this close run together, and at 2 they sank as a slab with a flat
/// bottom. The columns between get `INK_FILM`, which stays at the surface.
const INK_WISP: u16 = 125;
const INK_VARIES: u16 = 6;
const INK_FILM: u16 = 2;
/// With this much or less a wisp has stopped sinking, and spreads out evenly instead.
const INK_POOLS: u16 = 30;
/// Ink a sinking wisp leaves behind in each cell. It thickens the thread to about three cells.
const INK_TRAIL: u16 = 2;
/// Ink spent between one bend of a wisp and the next.
const INK_CURL: u16 = 18;
/// Water cools one tick in `WATER_CHILL`, so a warmed pool stays warm for a while; cooling every
/// tick, the slab keeps 42. On the global clock, not cell age (see `age_and_decay`). Boiling
/// barely moves: three pot sizes held under a flame for 40 s keep 18, 39 and 80 cells against
/// 17, 41 and 75 before, and now simmer, 9-11 cells over 120 at 10 s where there were none.
const WATER_CHILL: u32 = 16;
/// A burnt log smoulders in glowing cracks. Ember drains as fast as ever while it can light its
/// neighbours (above 90), so a fire spreads at full pace, but cells on a crack then hold between
/// `EMBER_CRACK_FLOOR` and 90, where they still read as heat, draining one tick in
/// `EMBER_CRACK_CLOCK`. Without them a painted log is dark 7 s after it lit; its cracks glow to 26
/// s (8 seeds), then ash over at the usual pace. Cracks run along the grain (`ember_crack`): a
/// scattered quarter of cells was tried too and read as speckle. A power of two on the global
/// clock, because `tick_count` wraps at 2^32 here and the JS mirror's does not.
const EMBER_CRACK_CLOCK: u32 = 32;
const EMBER_CRACK_FLOOR: u16 = 66;
/// Ice's temperature. Water no warmer freezes against ice; warmer water gives the ice `(energy -
/// ICE_TEMP) / MELT_SHARE` a tick instead and spends as much, or ice beside a flame barely melts.
/// Any higher, and a flame-warmed puddle, 50-80 at its edges, freezes anyway.
const ICE_TEMP: u16 = 40;
const MELT_SHARE: u16 = 8;
/// Ice that has taken this much warmth melts, into water at 60. Ice above `ICE_COLD` re-chills
/// one a tick, so a block the heat has left recovers; moonwater's ice is made at 110 and keeps
/// its mark, which a fall to 0 energy would strip.
const ICE_MELT: u16 = 180;
const ICE_COLD: u16 = 110;
/// How many ticks a shell's sparks fly outward before they droop, plain and star. A star
/// shell (a rocket a meteor lit) flies longer and so blooms half as wide again.
const SHELL_FLIGHT: u16 = 6;
const STAR_SHELL_FLIGHT: u16 = 10;
/// Moss's burst. Well-watered moss (energy over 150) with nothing left to take beside it
/// throws a patch across a narrow gap, one cell of open air, gas or water, onto soil or wood
/// two cells off, which damp moss can never cross. Its old burst was a second adjacent patch
/// in the same tick, and a creeping edge has only one cell to take: moss covered a watered
/// plank in 72-78 ticks with it and 67-80 without.
const SPORE_ODDS: u32 = 6;
const SPORE_JUMPS: [(i32, i32); 8] = [(2, 0), (-2, 0), (2, 2), (-2, 2), (0, 2), (2, -2), (-2, -2), (0, -2)];
/// Pollination. Pollen is not a seed: a mote that brushes the side of a flower of its own kind is
/// taken in, and that flower sets a seed, which glides off on the breeze away from it
/// (`glide_seed`) and grows only where it lands on soil or moss and is watered. Pollen does not
/// root straight into wet soil: a garden's soil is moss by the time it blooms, so no player would
/// see that happen.
///
/// A mote must have drifted a while first (`POLLINATE_AGE`): it leaves its crown from a face
/// beside it, and without the wait every mote would be a seed before it was seen as pollen.
/// It pollinates only from the side, with open air to glide into, because a seed set on top
/// of a head lodges between its petals and the next ones pile up on it.
const POLLINATE_AGE: u16 = 20;
const POLLINATE_ODDS: u32 = 30;
/// Below the 70 that counts as wet: a set seed waits for water before it can sprout.
const SET_SEED_ENERGY: u16 = 40;

/// A meteor's landing shakes petals and pollen off the flowers this far to either side of it, this far
/// above it and this far below (`docs/decisions/0039-landing-shakes-flowers.md`).
const GUST_REACH: i32 = 26;
const GUST_ABOVE: i32 = 34;
const GUST_BELOW: i32 = 8;
/// The odds that an open petal lets one go beside the rock, one in this many, and how many cells
/// farther off make that one more.
const PETAL_SHAKES: u32 = 4;
const PETAL_SHAKES_FADE: u32 = 3;
const POLLEN_SHAKES: u32 = 2;
const POLLEN_SHAKES_FADE: u32 = 6;
/// Cells of wall, stone, glass or wood in the way that shelter a flower. Two, because the rocks of
/// one shower land beside each other as pebbles, and one pebble would hide a flower from the next.
const GUST_SHELTER: u32 = 2;
/// A gust rises this far out of a hole before it spreads, unless a roof stops it, or the sides of a dent
/// in a rubble path would shelter the garden around it.
const GUST_CLIMBS: i32 = 4;
/// The ages at which shaken pollen stops rising, starts to blow away, begins to settle, and falls as
/// any mote does. The pause is what makes it a cloud that the wind then takes.
const POLLEN_RISES: u16 = 18;
const POLLEN_HANGS: u16 = 24;
const POLLEN_BLOWS: u16 = 46;
const POLLEN_SETTLES: u16 = 95;
/// The same for a petal, which is thrown at once.
const PETAL_THROWN: u16 = 12;
const PETAL_SAILS: u16 = 34;
const PETAL_SETTLES: u16 = 80;

/// Working in from the outside of a dry seed head, the odds that a landing stops at each seed, one in
/// this many, and how many cells farther off make that one fewer, down to `SEED_STOPS_LEAST`.
const SEED_STOPS: u32 = 5;
const SEED_STOPS_FADE: u32 = 8;
const SEED_STOPS_LEAST: u32 = 2;
/// Scraps of husk that fly with each seed. They fade as pollen does, so they show the burst without
/// leaving more seed about than a landing burns up.
const SEED_HUSKS: u32 = 2;
/// The ages at which a flung seed stops climbing, starts to come down, and goes on as a gliding seed does.
const SEED_FLUNG: u16 = 9;
const SEED_ARCS: u16 = 16;
const SEED_FALLS: u16 = 71;

/// How many grains deep a landing digs into sand, by how many columns off the strike they are
/// (`docs/decisions/0041-sand-splash.md`). The last column is dug half the time, or every dent is the same.
const SAND_DUG: [u32; 5] = [3, 3, 2, 1, 1];
/// A stone this young is a pebble the shower left, and a rock landing on it still strikes the sand below.
/// An older one is a path, which shelters what it lies on. `landingDust.ts` tells them apart the same way.
const PEBBLE_AGE: u16 = 200;
/// Thrown sand starts at an age below this, so no two grains climb quite as high.
const SAND_STARTS: u16 = 5;
/// The ages at which it stops climbing, starts to come down, and drops straight.
const SAND_CLIMBS: u16 = 14;
const SAND_TOPS: u16 = 18;
const SAND_FALLS: u16 = 60;
/// Coming down on sand it takes one low hop more. It is told by its age, which jumps ahead to here, and
/// the ages after that end the hop's climb, its run, and the hop. Past the last it only comes to rest.
const SAND_HOPS: u16 = 104;
const HOP_CLIMBS: u16 = 106;
const HOP_RUNS: u16 = 110;
const HOP_FALLS: u16 = 140;

/// How many cells deep a landing breaks ice, by how many columns off the strike they are
/// (`docs/decisions/0042-ice-cracks.md`). The last column goes half the time.
const ICE_BROKEN: [u32; 4] = [2, 2, 1, 1];
/// A piece broken off lies where it was until this age, so the cracks are seen to run first and the ice to
/// give way along them. Then it skates, and starts at one of `SPLINTER_STARTS` ages so they string out.
const SPLINTER_GOES: u16 = 40;
const SPLINTER_STARTS: u16 = 7;
/// The ages at which it can no longer climb out of the dent, drops from two cells a tick to one, then to
/// one every other tick, and stops.
const SPLINTER_CLIMBS: u16 = 48;
const SPLINTER_SLOWS: u16 = 50;
const SPLINTER_DRAGS: u16 = 64;
const SPLINTER_STOPS: u16 = 78;
/// How much sooner each tick on anything but ice brings it to a stop.
const SPLINTER_GRATES: u16 = 6;
/// The arms of the star a landing cracks into ice: which way each runs, in hundredths of a cell a step, and
/// about how many steps. Two race out under the surface, two slant down, and one goes nearly straight down.
const CRACK_ARMS: [(i32, i32, i32); 5] = [(-100, 16, 34), (100, 16, 34), (-100, 60, 22), (100, 60, 22), (25, 100, 16)];
/// An arm shallower than this runs close enough under the surface to loosen it.
const CRACK_SHALLOW: i32 = 50;
const CRACK_STEPS_A_TICK: i32 = 3;
/// How far a crack bends to stay in the ice: under a notch in the top, which painted ice has all along it, and
/// back up from the underside of a thin sheet.
const CRACK_BENDS: i32 = 3;
/// A crack shows from this age and has healed by the next. It starts younger the farther out it lies,
/// which is what makes it race. `shapeLanguage.ts` draws it, by the same two numbers.
const CRACK_SHOWS: u16 = 1000;
const CRACK_HEALS: u16 = 1150;
/// The rocks of a shower that land within this age and this far of a crack share its star, or they scribble
/// the ice white.
const CRACK_FRESH: u16 = 1024;
const CRACK_SHARED: i32 = 12;

/// A rock that lands in a pond throws the water up in a crown, and as that falls a jet answers it out of the
/// middle (`docs/decisions/0043-pond-crown.md`). Each sheet of water by how many columns from the strike it
/// goes up, how many cells tall it is, how fast its tip goes and how fast that leans out, in hundredths of a
/// cell a tick, and how many drops tear loose ahead of it. The crown's four go up on both sides.
const SPLASH_SHEETS: [(i32, i32, i32, i32, i32); 7] =
    [(4, 40, 268, 84, 4), (3, 38, 244, 74, 1), (5, 28, 206, 84, 2), (2, 24, 176, 40, 0), (0, 52, 350, 0, 4), (1, 40, 291, 3, 0), (2, 20, 192, 6, 0)];
/// The first sheet of the jet, and how long after the strike it sets off.
const SPLASH_JET: i32 = 4;
const SPLASH_JET_LATE: i32 = 19;
/// The foot of a sheet goes up this fast, and by `t` ticks it has fallen back this much times `t` squared, in
/// hundredths of a cell.
const SPLASH_FOOT: i32 = 40;
const SPLASH_FALL: i32 = 11;
/// This many rocks coming down together make the bigger splash.
const SPLASH_SHOWER: u32 = 8;
/// A rock that lands this close to a splash this young is part of it. A shower strays further: at 9, one in four
/// threw two crowns through each other.
const SPLASH_SHARED: i32 = 9;
const SPLASH_SHARED_BIG: i32 = 13;
const SPLASH_FRESH: i32 = 44;
/// The ring that runs out over the pond: how high it starts in each column, when, and for how many ticks each
/// row of it runs.
const RING_SHAPE: [i32; 4] = [1, 2, 2, 1];
const RING_LATE: i32 = 5;
const RING_LASTS: [i32; 3] = [48, 36, 28];
/// How far to each side of the strike the water comes out of the pond, row by row: a bowl.
const SPLASH_BOWL: [i32; 7] = [8, 7, 6, 5, 4, 3, 1];
/// A splash is over, and its pond level again, by this many ticks. Until then the water for this many columns
/// round it throws no mist: with the surface torn open it threw a row of a wide pond away in two minutes.
const SPLASH_LASTS: i32 = 160;
const SPLASH_CALMS: i32 = 70;
/// From here on, with everything down, the pond finds its level.
const SPLASH_LEVELS: i32 = 100;
/// Water in the air carries its place in the splash as its age: which sheet, how far down it, and how many
/// ticks it has been up. The ring is one more sheet.
const SPRAY_TICKS: i32 = 64;
const SPRAY_ROWS: i32 = 72;
const SPRAY_RING: i32 = SPLASH_SHEETS.len() as i32;

/// Where a cell of a splash can go up: its own place, or for lava one beside it.
const SPRAY_BESIDE: [(i32, i32); 5] = [(0, 0), (0, -1), (1, 0), (-1, 0), (0, 1)];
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
/// The whole splash leans in together, until even the blob that goes furthest comes down this many cells inside the
/// bank, or a small pool is rock round its edge after a few landings. Its highest cell is down this many ticks later
/// than its middle.
const LAVA_KEEPS: i32 = 2;
const LAVA_LATER: i32 = 4;
/// It heaps up no higher than this over where the pool stood, and this close to a bank not at all, or it leans on
/// what grows there and lights it.
const LAVA_HEAP: i32 = 4;
const LAVA_EDGE: i32 = 9;
/// Fewer columns than this without water, or lava, are a hole or something lying in the pool, and not its bank.
const POOL_GAP: i32 = 3;
/// How far over the surface a pool is followed to its banks, which is as far as `pond_top` looks, and through how many
/// rows: deeper than any splash digs.
const POOL_OVER: i32 = 5;
const POOL_ROWS: i32 = 18;
/// How thickly it falls back (`SPLASH_FALL`): the blobs a little faster than the rest.
const LAVA_FALL: i32 = 4;
const LAVA_BLOB_FALL: i32 = 6;
const LAVA_BOWL: [i32; 8] = [11, 10, 9, 8, 7, 6, 4, 2];
const LAVA_BIG_BOWL: [i32; 9] = [14, 13, 12, 11, 10, 9, 8, 6, 3];
/// How big a splash is (`docs/decisions/0045-thin-lava.md`): as many deep as the lava is up to `LAVA_ROCK`, all that
/// one rock throws, and `LAVA_SHOWER` for a whole shower in a pool one deeper. With too little lava round it for its
/// blobs it is smaller.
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
/// A blob back in the pool keeps its shape for this many ticks, and as many more by its variant, then melts in.
const LUMP_HOLDS: u16 = 60;
const LUMP_VARIES: u16 = 8;

/// Mushrooms: a mat that is still feeding pushes one up into open air now and then
/// (`docs/decisions/0030-moss-fungus-mushrooms.md`). Each is drawn as a grid in `MUSHROOM_ART`
/// (`app/src/rendering/shapeLanguage.ts`), and these are its cells as offsets from the base, the
/// stalk's bottom cell, in the order they open: breadth-first from the base, so every cell opens
/// touching one already open. `renderer:probe` holds the two together. Written by
/// `.tmp/mushrooms/gen.py`.
const MUSHROOM_SHAPES: [&[(i32, i32)]; 6] = [
    // fly agaric, 66 cells
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (-2, 0), (2, 0), (0, -3), (-1, -2), (1, -2), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (0, -5), (-1, -4), (1, -4), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (0, -9), (-1, -8), (1, -8), (-2, -7), (2, -7), (-3, -6), (3, -6), (-4, -5), (4, -5), (-1, -9), (1, -9), (-2, -8), (2, -8), (-3, -7), (3, -7), (-4, -6), (4, -6), (-5, -5), (5, -5), (-3, -8), (3, -8), (-4, -7), (4, -7), (-5, -6), (5, -6)],
    // penny bun, 54 cells
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (-2, 0), (2, 0), (0, -3), (-1, -2), (1, -2), (-2, -1), (2, -1), (-3, 0), (3, 0), (0, -4), (-1, -3), (1, -3), (-2, -2), (2, -2), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (-2, -7), (2, -7), (-3, -6), (3, -6), (-4, -5), (4, -5)],
    // inky cap, 47 cells
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (0, -4), (-1, -3), (1, -3), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (-3, -2), (3, -2), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-3, -1), (3, -1), (-1, -8), (1, -8), (-2, -7), (2, -7)],
    // lilac parasol, 49 cells
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (1, -1), (2, 0), (0, -3), (0, -4), (0, -5), (-1, -4), (1, -4), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4), (-1, -8), (1, -8), (-2, -7), (2, -7), (-3, -6), (3, -6), (-4, -5), (4, -5), (-5, -4), (5, -4), (-3, -7), (3, -7), (-4, -6), (4, -6), (-5, -5), (5, -5)],
    // chanterelle, 37 cells
    &[(0, -1), (-1, 0), (1, 0), (0, -2), (-1, -1), (1, -1), (0, -3), (-1, -2), (1, -2), (0, -4), (-1, -3), (1, -3), (0, -5), (-1, -4), (1, -4), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-1, -6), (1, -6), (-2, -5), (2, -5), (-2, -6), (2, -6), (-3, -5), (3, -5), (-3, -6), (3, -6), (-3, -7), (-4, -6), (3, -7), (4, -6), (-4, -7), (4, -7)],
    // blue cone, 35 cells
    &[(0, -1), (0, -2), (0, -3), (0, -4), (-1, -3), (1, -3), (0, -5), (-1, -4), (1, -4), (-2, -3), (2, -3), (0, -6), (-1, -5), (1, -5), (-2, -4), (2, -4), (-3, -3), (3, -3), (0, -7), (-1, -6), (1, -6), (-2, -5), (2, -5), (-3, -4), (3, -4), (0, -8), (-1, -7), (1, -7), (-2, -6), (2, -6), (-3, -5), (3, -5), (-4, -4), (4, -4)],
];
const MUSHROOM_HEADROOM: [i32; 6] = [9, 7, 8, 8, 7, 8];
/// Which design a mat cell fruits, by its variant; near a charged mat cell it is the blue cone (5).
const FRUIT_DESIGNS: [u8; 8] = [0, 1, 2, 3, 4, 1, 3, 0];
const FRUIT_COSMIC_DESIGN: u8 = 5;
/// A mat cell fruits only once it is this old, so a fresh dab settles into a mat first.
const FRUIT_AGE: u16 = 60;
/// Odds a feeding surface cell fruits, on a turn the mat acts (one tick in 48) and digests nothing.
const FRUIT_ODDS: u32 = 12;
/// No mushroom stands this close to another: caps are up to 11 wide, so two never touch.
const MUSHROOM_REACH_X: i32 = 11;
const MUSHROOM_REACH_Y: i32 = 12;
/// A mushroom rising this close to a charged mat cell is the blue cone. Moonwater charges only the
/// few surface cells it touches, and a dab has room for about one mushroom, so without a reach a plain
/// cell often wins the race. Two cells changed nothing; past four the audit's scene gains no more.
const FRUIT_CHARGE_X: i32 = 4;
const FRUIT_CHARGE_Y: i32 = 3;
/// A base opens a cell on one tick in this many, so a mushroom rises over seconds, watched.
const MUSHROOM_GROWS: u32 = 2;
/// How long a mushroom stands, by its base's age (90 s), and then the odds a tick it rots.
const MUSHROOM_LIFE: u16 = 1800;
const MUSHROOM_WILT: u32 = 200;
/// Odds a tick that a mushroom cell whose base has gone crumbles to soil.
const MUSHROOM_CRUMBLES: u32 = 24;
/// One open face in this many pours per tick.
const WELLSPRING_POUR: u32 = 7;
/// How far a spring will push through its own material to reach open space.
const WELLSPRING_REACH: i32 = 4;
/// On a wellspring, the rooted flag latches a lesson learned under the current chill, so the
/// spring holds it until the ice is gone. Every other reader of `FLAG_ROOTED` is guarded on a
/// seed, stem or flower, and the spring's renderer reads no flags. It is a flag rather than
/// spare bits of `energy` because a scene load clamps energy to 255: a latch kept there turned
/// a spring saved mid-lesson into one remembering material 255, which never pours.
const FLAG_TAUGHT: u16 = FLAG_ROOTED;
/// On oil, the rooted flag marks a cell a spring poured, the only oil that fades
/// (`OIL_SPRING_FADES`). The same bit for the same reason as `FLAG_TAUGHT`: every other reader
/// of `FLAG_ROOTED` is guarded on a seed, stem or flower, and oil's renderer reads only its frost
/// and sheen.
const FLAG_SPRING_OIL: u16 = FLAG_ROOTED;
/// On steam, the rooted bit marks a puff (`billow`): vapour that only fades. Every other reader
/// of `FLAG_ROOTED` is guarded on its own kind, and the vapour renderer reads no flags.
const FLAG_PUFF: u16 = FLAG_ROOTED;
/// On moonwater, the rooted bit marks a cell stardust has put ink in, or ink has reached (`sink_ink`).
/// Energy alone cannot tell: when moonwater wears its way into a rock, the water beside it is still
/// dampening that cell as stone and leaves it at up to 255, which would be ink from nowhere.
const FLAG_INK: u16 = FLAG_ROOTED;
/// On pollen, the rooted bit marks a petal a flower shed (`flower.wilts`) rather than a mote it
/// puffed: the two were one cell, so every fallen petal was drawn as pollen. Its variant already
/// carries the species. Every other reader of `FLAG_ROOTED` is guarded on its own kind, and a
/// mote that sets seed builds the seed's flags afresh, so a petal never lands a rooted seed.
const FLAG_PETAL: u16 = FLAG_ROOTED;
/// On pollen, the windborne bit marks a mote or petal a meteor shook loose, still riding the gust
/// (`ride_gust`), and the drift bit which way. The bedded bit, otherwise read only on stone,
/// marks the pollen, which rises before it blows away; a petal is thrown at once.
const FLAG_LIFTED: u16 = FLAG_BEDDED;
/// On pollen, both marks at once: a scrap of husk off a dry seed head, which flies with the seeds.
const FLAG_HUSK_SCRAP: u16 = FLAG_PETAL | FLAG_LIFTED;
/// On a flower, the bedded bit marks a petal that has dried on the stalk as part of a seed head. A mark
/// and not a reading of age and energy, because rain gives a dry petal its energy back, and the head
/// would be half flower again.
const FLAG_HUSK: u16 = FLAG_BEDDED;
/// On a seed, the bedded bit with the windborne one marks a seed a meteor flung out of its head, which
/// arcs away instead of gliding.
const FLAG_FLUNG: u16 = FLAG_BEDDED;
/// On sand, the windborne bit marks a grain a meteor threw up, until it comes to rest.
const FLAG_THROWN: u16 = FLAG_WINDBORNE;
/// On ice, the windborne bit marks a splinter a meteor broke off, until it comes to rest, and the drift bit
/// which way it skates. The bedded bit marks a crack, which its age shows and then heals.
const FLAG_SPLINTER: u16 = FLAG_WINDBORNE;
const FLAG_CRACKED: u16 = FLAG_BEDDED;
/// On water, moonwater and lava, the windborne bit marks a cell a meteor threw into the air, until it comes down
/// (`throw_splash`), the drift bit which way, and the bedded bit that a whole shower threw it.
const FLAG_AIRBORNE: u16 = FLAG_WINDBORNE;
const FLAG_BIG_SPLASH: u16 = FLAG_BEDDED;
/// On water, moonwater and ice, the scorched bit marks a cell a spring poured (`SPRINGS_HOLD`). Nothing else reads
/// it on them. Ice carries it because a lake that froze and thawed would otherwise count as nobody's, and the
/// spring would pour another on top. Water that boils off loses it. Oil's mark is the rooted bit, but on moonwater that is `FLAG_INK`; and the bits a splash uses are
/// wiped as it lands, so every meteor would turn some of the lake to water that never fades.
const FLAG_SPRING_WATER: u16 = FLAG_SCORCHED;
/// On lava that is not in the air, the bedded bit marks a blob that has come down and not melted in yet.
const FLAG_LUMP: u16 = FLAG_BEDDED;
/// On steam, the drift bit marks a wisp that has already billowed, so it puffs once. The bit is
/// otherwise read only on oil, a gliding seed and a mote in a gust.
const FLAG_BILLOWED: u16 = FLAG_DRIFT_EAST;
/// On fungus, the windborne bit marks a mushroom: a cell a fungus mat pushed up into the air
/// (`update_mushroom`), not mat. The bit is otherwise read only on a gliding seed or mote. Kept by
/// `FLAG_MASK`, so a saved mushroom stays one.
const FLAG_FRUIT: u16 = FLAG_WINDBORNE;
/// On a mushroom, the rooted bit marks its base: the stalk's bottom cell, standing on the mat,
/// which opens the rest of the mushroom and holds it up, as a crown does a flower's head.
const FLAG_FRUIT_BASE: u16 = FLAG_ROOTED;
/// How long a re-taught spring keeps its latch once it is free of ice, in ticks (about 30 s).
/// The cell's own `age` is the clock: nothing else reads a wellspring's age, and a scene load
/// keeps it, where it clamps energy.
const LESSON_HOLD: u16 = 600;

/// Below this an ember has gone out: inert char that only relights from outside.
const COLD_CHAR_ENERGY: u16 = 30;
/// Stored moisture that still counts as damp ground under a seed.
const SOIL_DAMP_ENERGY: u16 = 60;

// ── The slow world ───────────────────────────────────────────────────────────
// Odds are per slow step, and a step is roughly "a few hours away" — see
// `Universe::slow_step`. They are tuned so a night away moves a hearth
// noticeably and a day away moves it most of the way, without any single step
// being large enough to feel like the scene was edited.
const SLOW_CHAR_SETTLES: u32 = 6;
const SLOW_SEED_SCATTERS: u32 = 3;
/// Deliberately the slowest odds in the slow world: rock should feel like the one thing here
/// that takes days, not a night.
const SLOW_SAND_COMPACTS: u32 = 8;
/// Settling through a liquid happens on one tick in this many. Slower than falling through
/// air, so a grain dropped into a pond visibly drifts down rather than vanishing to the bed.
/// A tick-parity gate rather than a roll: sinking consumes no RNG in either engine.
const SINK_EVERY: u32 = 3;
/// Moving water throws spray: each time a water or moonwater cell actually moves, it turns to
/// mist at 1 in this many. Water with nowhere to go never moves, so a settled pond or a lake
/// bed keeps every cell — while a pour, a fountain and a thin film that keeps shifting lose
/// some. This is the deliberate water sink; see `try_move` for the accidental one it replaced.
/// Water a spring poured can roll at rest too (`SPRINGS_HOLD`).
const MIST_ODDS: u32 = 450;
/// Once the springs on the board hold more water than this, all they poured mists at rest as well as on the
/// move. A spring's lake lies level and still, so without it a spring fills the board to its own height (30%).
/// At this a spring of the default brush or smaller holds about 7% of the 220x140 board, and fills any smaller
/// basin to the brim. One that pours more holds more (17% at the largest brush), and each spring adds its own. Misting at rest from the first drop instead kept a small spring to a puddle: a third
/// of the lake, and a boulder under it wore away because the lake never rose over it.
const SPRINGS_HOLD: usize = 2150;
/// How far along its row water looks for somewhere to drop (`nearest_fall`). A 10 s pour into a tank
/// 136 columns wide is level about 6 s after it stops at 32 and at 64, and 32 costs less.
const WATER_SEEKS: i32 = 32;
/// Lava with three or more hot neighbours, deep in a pool, cools too: one roll in this many,
/// against one in 8 at an exposed edge. Lava never deletes lava (`try_move`), so a pour stays a
/// pool, and a pool must set or a lava spring floods the board (28% at 8,000 ticks, still
/// rising). With it a pour sets to stone in 50-75 s, and a spring builds a stone hill over
/// itself (about 13% of the board since lava is thick, 24% when it flowed as water does) and
/// is sealed by it.
const LAVA_DEEP_COOLS: u32 = 24;
/// Lava at the surface of a heap creeps sideways one roll in this many (`update_lava`); lava
/// under more lava is pushed aside every time. At 8 a pour on an open floor is a dome about
/// three times as wide as it is tall, 15 s on. At 4 it slumped into a flatter, wider puddle.
const LAVA_CREEPS: u32 = 8;
/// Oil a spring poured fades: one of oil's moving ticks in this many, moving or at rest, so a
/// cell lasts about 25 s. Oil never deletes oil (`try_move`) and comes to rest as a sheet, so
/// nothing else bounds a spring: without this it flooded 31.9% of the board, and thinning only
/// MOVING spring oil still reached 24% by 16,000 ticks, because a finished layer lies still.
/// At 250 an oil spring holds about 7.3% of the 220x140 board from tick 4,000 to 16,000, the
/// size of a water spring's lake. Oil a player pours never fades.
const OIL_SPRING_FADES: u32 = 250;

// Rule odds: each is one roll in N. engine.ts declares the same names with the same
// values, and `npm run test:parity` fails if the two disagree.
// Fire, lava and embers.
const FIRE_SMOKES: u32 = 7;
const FIRE_BURNS_OUT: u32 = 18;
const FIRE_BOILS_MOONWATER: u32 = 2;
const FIRE_GLASSES_SAND: u32 = 7;
const LAVA_BOILS_MOONWATER: u32 = 3;
const LAVA_GLASSES_SAND: u32 = 4;
const LAVA_IGNITES: u32 = 3;
const LAVA_MELTS_STARDUST: u32 = 40;
const LAVA_EDGE_COOLS: u32 = 8;
const QUENCHED_LAVA_SETS: u32 = 3;
const COOLED_LAVA_SETS: u32 = 4;
const WALL_THAWS_BY_FLAME: u32 = 6;
const WALL_DRIES_BY_FLAME: u32 = 10;
const DOUSED_EMBER_STEAMS: u32 = 2;
const EMBER_SMOKES: u32 = 9;
// Water, ice and steam.
const HOT_WATER_STEAMS: u32 = 20;
const MOONWATER_STARS_OIL: u32 = 4;
const CHAR_WASHES: u32 = 12;
const SOOT_RINSES: u32 = 5;
const SOAKED_STONE_ERODES: u32 = 2000;
const ICE_FREEZES_WATER: u32 = 5;
const ICE_FREEZES_MOONWATER: u32 = 10;
const ICE_FROSTS_STEAM: u32 = 4;
const ICE_FROSTS_FREEZABLE: u32 = 4;
const STEAM_FREEZES_BY_ICE: u32 = 5;
const STEAM_CONDENSES_ON_STONE: u32 = 4;
const STEAM_CONDENSES_ON_GLASS: u32 = 4;
// Stardust, motes, meteors, rockets and sparks.
const STARDUST_CHARGES_LIFE: u32 = 12;
const STARDUST_CHARGES_SOIL: u32 = 14;
const STARDUST_SPARKLES_FIRE: u32 = 2;
const STARDUST_ETCHES_STONE: u32 = 12;
const STARDUST_SHEENS_OIL: u32 = 12;
const INK_SINKS: u32 = 2;
const INK_BENDS: u32 = 2;
const INK_DRIFTS_LEVEL: u32 = 4;
const INK_STOPS: u32 = 5;
const INK_SPREADS: u32 = 10;
const SETTLED_MOTE_STIRS: u32 = 3;
const METEOR_LEAVES_STARDUST: u32 = 2;
const METEOR_SPLASHES_FIRE: u32 = 3;
const METEOR_GLASSES_SAND: u32 = 2;
const PIT_STAYS_SAND: u32 = 4;
const THROWN_SAND_LANDS: u32 = 4;
const BURIED_SAND_LATE: u32 = 6;
const CRACK_LOOSENS: u32 = 4;
const BURIED_SPLINTER_STAYS: u32 = 60;
const SPLINTER_FALLS_OUT: u32 = 3;
const SPLINTER_MELTS: u32 = 60;
const METEOR_TRAIL_SPARKS: u32 = 3;
const ROCKET_SWAYS: u32 = 3;
const ROCKET_SHEDS_SPARK: u32 = 3;
const ROCKET_SHEDS_SMOKE: u32 = 2;
const BURST_IGNITES: u32 = 3;
const SPARK_LEAVES_STARDUST: u32 = 6;
// Soil, plants and fungus. A `_COSMIC` value is for a stardust-charged cell.
const SOIL_GREENS: u32 = 12;
const SOIL_GREENS_COSMIC: u32 = 7;
const SEED_SPROUTS: u32 = 8;
const SEED_SPROUTS_COSMIC: u32 = 4;
const SEED_ROTS_BY_FUNGUS: u32 = 10;
const MOSS_SMOTHERS_SEED: u32 = 12;
const STEM_GROWS: u32 = 4;
const PETAL_OPENS: u32 = 3;
const PETAL_OPENS_COSMIC: u32 = 2;
const POLLEN_LEAVES: u32 = 200;
const POLLEN_LEAVES_COSMIC: u32 = 90;
const SPENT_PETAL_FALLS: u32 = 400;
const MOSS_DRIPS_DEW: u32 = 60;
const DRY_MOSS_ACTS: u32 = 120;
const MOSS_SPREADS_SOFT: u32 = 8;
const MOSS_SPREADS_STONE: u32 = 10;
const FUNGUS_ACTS: u32 = 48;
const FUNGUS_TAKES_SEED: u32 = 4;
const FUNGUS_TAKES_MOSS: u32 = 7;
const FUNGUS_SPREADS: u32 = 5;
const FAIRY_RING_SOWS: u32 = 10;
const FUNGUS_STARVES: u32 = 20;

/// Mist is cool vapour — steam at the bottom of its energy range, so it reads as a faint
/// sheen rather than as a kettle.
const MIST_ENERGY: u16 = 30;
/// A puff's energy, and so its life: steam drains 2 a tick and a puff goes when it reaches 0, about
/// 3 s. (`docs/decisions/0017-steam-billows.md`)
const PUFF_ENERGY: u16 = 120;
/// Where a billowing wisp puffs, around the cell it rose into: a diamond two cells across each way.
/// A plus of four is invisible at play size. Nearest first: a puff goes only where air joins it to
/// the wisp (`billow`), so each cell's way in comes before it.
const PUFF_SHAPE: [(i32, i32); 12] = [
    (-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1), (-2, 0), (2, 0), (0, -2), (0, 2),
];
/// Every offset clears PLANT_SPACING, so a scattered seed lands where it can grow.
const SCATTER_OFFSETS: [i32; 8] = [6, -6, 9, -9, 12, -12, 15, -15];
const SCATTER_REACH: i32 = 14;

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Cell {
    pub kind: u8,
    pub variant: u8,
    pub age: u16,
    pub energy: u16,
    pub flags: u16,
}

impl Cell {
    const fn empty() -> Self {
        Self {
            kind: Material::Empty as u8,
            variant: 0,
            age: 0,
            energy: 0,
            flags: 0,
        }
    }

    fn new(kind: u8, variant: u8, energy: u16) -> Self {
        Self {
            kind,
            variant,
            age: 0,
            energy,
            flags: 0,
        }
    }

    fn is_empty(self) -> bool {
        self.kind == Material::Empty as u8
    }
}

pub struct Universe {
    width: u32,
    height: u32,
    cells: Vec<Cell>,
    tick_count: u32,
    rng: u32,
    /// Splashes under way. A saved board does not keep them: what is in the air then just comes down.
    splashes: Vec<Splash>,
    /// Whether the springs hold all they may, read at the start of every tick (`SPRINGS_HOLD`).
    springs_full: bool,
}

/// A splash: the column and row of the pond's surface that was struck, how many ticks ago, whether it is a pool
/// of lava, how big a splash that is and how far the pool runs to the west and east, whether a whole shower struck
/// it, how much of it has gone up, whether a wellspring is on the board, and what is still to go up, first come first.
struct Splash {
    x: i32,
    y: i32,
    beat: i32,
    lava: bool,
    size: i32,
    reach: [i32; 2],
    big: bool,
    dug: i32,
    sprung: bool,
    waiting: Vec<Spray>,
}

/// One cell of a splash: the column of the pool it comes from (for a blob, that of its middle), the age it carries
/// at the start, how long after the strike it goes, the column it goes up from, how much higher or lower than the
/// middle of its blob it is, how fast it goes up and out, and how fast it falls back.
#[derive(Clone, Copy)]
struct Spray {
    root: i32,
    mark: i32,
    late: i32,
    way: i32,
    foot: i32,
    rise: i32,
    up: i32,
    out: i32,
    fall: i32,
}

impl Spray {
    fn new(sheet: i32, row: i32, big: bool, way: i32) -> Self {
        let (foot, _, speed, lean, loose) = SPLASH_SHEETS[sheet as usize];
        let (tall, crown) = (Self::tall(sheet, big), sheet < SPLASH_JET);
        let speed = if big { speed * 6 / 5 } else { speed };
        let lean = if big { lean * 13 / 10 } else { lean };
        // Each cell a little slower than the one above it, so a sheet stays whole from the pond to its tip.
        let left = (tall - row).max(0);
        let ahead = (loose - row).max(0);
        Spray {
            root: 0,
            mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,
            late: if crown { 0 } else { SPLASH_JET_LATE },
            way,
            foot: way * (foot + if big && crown { 3 } else { 0 }),
            rise: 0,
            up: SPLASH_FOOT + (speed - SPLASH_FOOT) * left / tall + 14 * ahead,
            out: lean * left * left / (tall * tall) + lean * ahead / 16,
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
            let foot = way * (LAVA_CROWN_FOOT[size] + part);
            return Spray {
                root: foot,
                mark,
                late: 0,
                way,
                foot,
                rise: 0,
                up: LAVA_FOOT + LAVA_CROWN_UP[size] * left / tall,
                out: 4 + lean * (3 * left * left + left * tall) / (4 * tall * tall),
                fall: LAVA_FALL,
            };
        }
        if part < LAVA_BIG_BLOB {
            let (foot, up, lean, lump, late) = LAVA_BLOBS[(part - LAVA_CROWN) as usize];
            let (up, lean) = if big { (up * 59 / 50, lean * 6 / 5) } else { (up, lean) };
            let blob = Spray { root: foot, mark, late, way, foot, rise: 0, up, out: lean, fall: LAVA_BLOB_FALL };
            if let Some((dx, dy)) = lump_cell(lump, row) {
                return Spray { foot: foot + way * dx, rise: -dy, ..blob };
            }
            let string = up / 15;
            let left = string - 1 - (row - lump_cells(lump));
            return Spray { up: LAVA_STRING_FOOT + (up - LAVA_STRING_FOOT) * left / string, out: lean * left / string, ..blob };
        }
        let up = LAVA_BIG_UP[size];
        let middle = Spray { root: 0, mark, late: LAVA_BIG_LATE[size], way, foot: 0, rise: 0, up, out: 0, fall: LAVA_FALL };
        if part == LAVA_BIG_BLOB {
            let (dx, dy) = lump_cell(LAVA_BIG_SIZE[size], row).unwrap_or((0, 0));
            return Spray { foot: dx, rise: -dy, ..middle };
        }
        Spray { foot: way * (part - LAVA_BIG_BLOB - 1), up: up - row * (up - LAVA_FOOT) / LAVA_NECK_TALL, ..middle }
    }

    fn part(&self) -> i32 {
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

    fn tall(sheet: i32, big: bool) -> i32 {
        let tall = SPLASH_SHEETS[sheet as usize].1;
        if big { tall * 27 / 20 } else { tall }
    }

    /// The splash a cell in the air is part of.
    fn of(cell: Cell) -> Self {
        let place = cell.age as i32 / SPRAY_TICKS;
        let way = if cell.flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        let make = if cell.kind == Material::Lava as u8 { Self::molten } else { Self::new };
        make(place / SPRAY_ROWS, place % SPRAY_ROWS, cell.flags & FLAG_BIG_SPLASH != 0, way)
    }

    /// How far out and how high it is, `t` ticks after it set off.
    fn at(self, t: i32) -> (i32, i32) {
        (self.way * ((self.out * t + 50) / 100), (self.up * t - self.fall * t * t + 50).div_euclid(100) + self.rise)
    }
}

impl Splash {
    /// How wide each row it is dug from is, to either side, from the surface down.
    fn bowl(&self) -> &'static [i32] {
        match self.size {
            _ if !self.lava => &SPLASH_BOWL,
            LAVA_ROCK => &LAVA_BOWL,
            LAVA_SHOWER => &LAVA_BIG_BOWL,
            _ => &LAVA_THIN_BOWL,
        }
    }

    /// Whether a cell is in the pool, between its banks and no higher than it stood.
    fn holds(&self, x: i32, y: i32) -> bool {
        y >= self.y && (-self.reach[0]..=self.reach[1]).contains(&(x - self.x))
    }

    /// How high the lava may heap up in a column, over where the pool stood.
    fn heap(&self, x: i32) -> i32 {
        let off = x - self.x;
        if off - LAVA_EDGE < -self.reach[0] || off + LAVA_EDGE > self.reach[1] { 0 } else { LAVA_HEAP }
    }

    /// A cell of lava, going up only as high as its pool is deep, and out only as far as it goes.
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

impl Universe {
    pub fn new(width: u32, height: u32, seed: u32) -> Self {
        let width = width.max(16);
        let height = height.max(16);
        Self {
            width,
            height,
            cells: vec![Cell::empty(); (width * height) as usize],
            tick_count: 0,
            rng: seed.max(1),
            splashes: Vec::new(),
            springs_full: false,
        }
    }

    pub fn width(&self) -> u32 {
        self.width
    }

    pub fn height(&self) -> u32 {
        self.height
    }

    pub fn tick_count(&self) -> u32 {
        self.tick_count
    }

    pub fn cell_stride() -> u32 {
        size_of::<Cell>() as u32
    }

    pub fn cells_ptr(&self) -> *const Cell {
        self.cells.as_ptr()
    }

    pub fn cells_byte_len(&self) -> u32 {
        (self.cells.len() * size_of::<Cell>()) as u32
    }

    pub fn clear(&mut self) {
        for cell in &mut self.cells {
            *cell = Cell::empty();
        }
        self.tick_count = 0;
        self.splashes.clear();
    }

    pub fn paint(&mut self, x: i32, y: i32, radius: u32, material: u8, density: u32) {
        let radius = radius.max(1) as i32;
        let radius_sq = radius * radius;
        let density = density.clamp(1, 100);
        for dy in -radius..=radius {
            for dx in -radius..=radius {
                if dx * dx + dy * dy > radius_sq {
                    continue;
                }
                let px = x + dx;
                let py = y + dy;
                if !self.in_bounds(px, py) {
                    continue;
                }
                // Sub-full density sprinkles individual grains, like a real pour.
                if density < 100 && self.rand() % 100 >= density {
                    continue;
                }
                let idx = self.idx(px as u32, py as u32);
                let kind = material.min(Material::Spark as u8);
                self.cells[idx] = if kind == Material::Empty as u8 {
                    Cell::empty()
                } else {
                    let variant = self.variant_for(px as u32, py as u32, kind);
                    Cell::new(kind, variant, starting_energy(kind))
                };
            }
        }
    }

    pub fn load_cells(&mut self, data: &[u8]) -> bool {
        if data.len() != self.cells.len() * size_of::<Cell>() {
            return false;
        }
        self.splashes.clear();
        for (idx, chunk) in data.chunks_exact(size_of::<Cell>()).enumerate() {
            let kind = chunk[0].min(Material::Spark as u8);
            self.cells[idx] = if kind == Material::Empty as u8 {
                Cell::empty()
            } else {
                Cell {
                    kind,
                    variant: chunk[1] & 7,
                    age: u16::from_le_bytes([chunk[2], chunk[3]]),
                    // Every energy is held to 255 but a stalk's: its growth budget runs to
                    // STEM_BUDGET_MAX, and clamping it cut a stalk saved mid-growth to five cells.
                    energy: u16::from_le_bytes([chunk[4], chunk[5]])
                        .min(if kind == Material::Stem as u8 { STEM_BUDGET_MAX } else { 255 }),
                    flags: u16::from_le_bytes([chunk[6], chunk[7]]) & FLAG_MASK,
                }
            };
            // Water or lava saved in the air is only that, and falls: its splash was not saved.
            if is_airborne(self.cells[idx]) {
                self.cells[idx].flags &= !(FLAG_AIRBORNE | FLAG_DRIFT_EAST | FLAG_BIG_SPLASH);
            }
        }
        true
    }

    pub fn tick(&mut self) {
        self.tick_count = self.tick_count.wrapping_add(1);
        self.rng = self.rng.wrapping_add(0x9e37_79b9);

        let old = self.cells.clone();
        let poured = |c: &&Cell| is_water_like(c.kind) && c.flags & FLAG_SPRING_WATER != 0;
        self.springs_full = old.iter().filter(poured).count() > SPRINGS_HOLD;
        let mut next = old.clone();
        self.age_and_decay(&mut next);
        self.apply_reactions(&old, &mut next);

        let bottom_up = self.bottom_up_indices();
        for idx in bottom_up {
            let cell = old[idx];
            match cell.kind {
                x if x == Material::Sand as u8 => self.update_sand(idx, cell, &old, &mut next),
                x if x == Material::Ice as u8 && cell.flags & FLAG_SPLINTER != 0 => {
                    self.skate_splinter(idx, cell, &old, &mut next)
                }
                x if x == Material::Soil as u8 => self.update_soil(idx, cell, &old, &mut next),
                x if x == Material::Stone as u8 => self.update_stone(idx, cell, &old, &mut next),
                x if x == Material::Stardust as u8 => {
                    self.update_stardust(idx, cell, &old, &mut next)
                }
                x if x == Material::Pollen as u8 => self.update_pollen(idx, cell, &old, &mut next),
                x if x == Material::Meteor as u8 => self.update_meteor(idx, cell, &old, &mut next),
                x if x == Material::Rocket as u8 && cell.energy == 0 => {
                    self.update_powder(idx, cell, &old, &mut next, 1)
                }
                x if x == Material::Water as u8 => self.update_liquid(idx, cell, &old, &mut next),
                x if x == Material::Moonwater as u8 => self.update_liquid(idx, cell, &old, &mut next),
                x if x == Material::Oil as u8 => self.update_oil(idx, cell, &old, &mut next),
                x if x == Material::Lava as u8 => self.update_lava(idx, cell, &old, &mut next),
                _ => {}
            }
        }

        let top_down = self.top_down_indices();
        for idx in top_down {
            let cell = old[idx];
            match cell.kind {
                x if x == Material::Smoke as u8 => self.update_gas(idx, cell, &old, &mut next, 1),
                x if x == Material::Steam as u8 => self.update_gas(idx, cell, &old, &mut next, 1),
                x if x == Material::Fire as u8 => self.update_fire(idx, cell, &old, &mut next),
                x if x == Material::Rocket as u8 && cell.energy > 0 => {
                    self.update_rocket(idx, cell, &old, &mut next)
                }
                x if x == Material::Spark as u8 => self.update_spark(idx, cell, &old, &mut next),
                x if x == Material::Seed as u8 => self.update_seed(idx, cell, &old, &mut next),
                x if x == Material::Stem as u8 => self.update_stem(idx, cell, &old, &mut next),
                x if x == Material::Flower as u8 => self.update_flower(idx, cell, &old, &mut next),
                x if x == Material::Moss as u8 => self.update_moss(idx, cell, &old, &mut next),
                x if x == Material::Fungus as u8 => self.update_fungus(idx, cell, &old, &mut next),
                _ => {}
            }
        }

        self.throw_splash(&mut next);
        self.sink_ink(&mut next);
        self.share_heat(&mut next);
        self.cells = next;
    }

    /// A rock strikes a pond, or a pool of lava, at column `x`, at or near row `y`: wide enough to stand a crown on,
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
        let reach = [-1, 1].map(|way| self.pool_reach(x, y, way, lava, next));
        let big = rocks >= SPLASH_SHOWER;
        let mut splash = Splash { x, y, beat: 0, lava, size: 0, reach, big, dug: 0, sprung, waiting: Vec::new() };
        if lava {
            self.fill_lava(&mut splash, next);
        } else {
            for sheet in 0..SPRAY_RING {
                for row in 0..Spray::tall(sheet, big) {
                    for way in [1, -1] {
                        let spray = Spray::new(sheet, row, big, way);
                        // It goes up where there is water, not through the bank nor out of the next pond.
                        let from = x + spray.foot;
                        if (spray.foot != 0 || way == 1) && splash.holds(from, y) && self.pond_top(from, y, lava, next).is_some() {
                            splash.waiting.push(spray);
                        }
                    }
                }
            }
            splash.waiting.sort_by_key(|spray| -spray.up);
        }
        self.splashes.push(splash);
    }

    /// How many columns the pool a rock struck goes on to one side, up to the wall between it and the next. It is
    /// followed from column to column by the rows it is in, one bit each: under a wall that leans, or a crust, the
    /// top of a column alone does not say whose it is.
    fn pool_reach(&self, x: i32, y: i32, way: i32, lava: bool, next: &[Cell]) -> i32 {
        let top = y - POOL_OVER;
        let solid = |x: i32, y: i32| !gives_way(self.cell_or_wall(x, y, next), lava);
        let wet = |x: i32| {
            let holds = |&row: &i32| !solid(x, top + row) && !self.is_open(x, top + row, next);
            (0..POOL_ROWS).filter(holds).fold(0u32, |rows, row| rows | 1 << row)
        };
        let fill = |mut pool: u32, wet: u32| loop {
            let more = (pool | pool << 1 | pool >> 1) & wet;
            if more == pool {
                return pool;
            }
            pool = more;
        };
        // In lava one deep a stone on the bed is as high as the pool, so a wall there has to stand over it.
        let row = if is_still(self.cell_or_wall(x, y + 1, next), lava) { y } else { y - 1 };
        let mut pool = fill(1 << POOL_OVER, wet(x));
        let (mut reach, mut gap, mut wall) = (0, 0, 0);
        for off in 1..SPLASH_CALMS {
            let cx = x + way * off;
            let here = wet(cx);
            let ours = fill(pool & here, here);
            if ours == 0 {
                // Water gets past one cell of bank (`update_liquid` hops two), so a wall is two thick.
                gap += 1;
                wall += (here != 0 || solid(cx, row) && solid(cx, row + 1)) as i32;
                if wall > 1 || gap >= POOL_GAP {
                    break;
                }
                continue;
            }
            (pool, gap, wall) = (ours, 0, 0);
            if self.pond_top(cx, y, lava, next).is_some_and(|at| ours >> (at - top) & 1 == 1) {
                reach = off;
            }
        }
        reach
    }

    /// As big a splash as a pool of lava is deep, and has lava for. A blob goes whole or not at all: half of one is
    /// only a bit of lava.
    fn fill_lava(&self, splash: &mut Splash, next: &[Cell]) {
        splash.size = self.lava_deep(splash.x, splash.y, next).min(if splash.big { LAVA_SHOWER } else { LAVA_ROCK });
        loop {
            splash.big = splash.size == LAVA_SHOWER;
            let mut goes: Vec<Vec<Spray>> =
                Spray::groups(splash.size).iter().map(|group| group.iter().map(|&spray| splash.fit(spray)).collect()).collect();
            goes.retain(|group| {
                let from = splash.x + group[0].root;
                splash.holds(from, splash.y) && self.pond_top(from, splash.y, true, next).is_some()
            });
            let mut left = self.lava_to_throw(splash, next);
            let lumps: usize = goes.iter().filter(|group| group[0].is_lump()).map(Vec::len).sum();
            // Or one side throws a blob and the other crumbs, and a neck goes up with nothing on it.
            if splash.size > 1 && lumps as i32 > left {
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
        let [west, east] = splash.reach;
        (-wide.min(west)..=wide.min(east)).map(|off| (self.lava_deep(splash.x + off, splash.y, next) - leaves).max(0)).sum()
    }

    /// How deep the lava lies in a column, as far down as a splash digs.
    fn lava_deep(&self, x: i32, y: i32, next: &[Cell]) -> i32 {
        let Some(top) = self.pond_top(x, y, true, next) else { return 0 };
        (top..top + LAVA_DUG).take_while(|&row| is_still(self.cell_or_wall(x, row, next), true)).count() as i32
    }

    fn is_splashing(&self, x: i32, y: i32) -> bool {
        self.splashes.iter().any(|splash| {
            let shared = if splash.big || splash.lava { SPLASH_SHARED_BIG } else { SPLASH_SHARED };
            splash.beat < SPLASH_FRESH && (splash.x - x).abs() <= shared && (splash.y - y).abs() <= shared
        })
    }

    /// Whether column `x` is part of a splash still under way, and its pond is to be kept. A spring fills its pond
    /// again by itself, and mist is the only sink it has: with a rock every five seconds and no mist, one filled a
    /// third of the board in seven minutes.
    fn is_calmed(&self, x: i32) -> bool {
        self.splashes.iter().any(|splash| !splash.lava && !splash.sprung && (splash.x - x).abs() <= SPLASH_CALMS)
    }

    /// Whether a stone has no more than one other beside it. The smallest brush paints five in a cross, so nothing
    /// anybody has built is lone.
    fn is_lone(&self, idx: usize, next: &[Cell]) -> bool {
        let (x, y) = self.xy(idx);
        self.neighbor_indices(x, y).into_iter().filter(|&nidx| next[nidx].kind == Material::Stone as u8).count() < 2
    }

    /// Whether column `x` is part of a pool of lava a rock has just struck.
    fn is_heaving(&self, x: i32) -> bool {
        self.splashes.iter().any(|splash| splash.lava && (splash.x - x).abs() <= SPLASH_CALMS)
    }

    /// The row of a pond's surface in a column, near a row, if it is two deep there. Lava is a pool however thin.
    fn pond_top(&self, x: i32, near: i32, lava: bool, cells: &[Cell]) -> Option<i32> {
        let still = |y: i32| is_still(self.cell_or_wall(x, y, cells), lava);
        let top = (near - 5..=near + 6).find(|&y| still(y))?;
        (lava || still(top + 1)).then_some(top)
    }

    fn is_open(&self, x: i32, y: i32, cells: &[Cell]) -> bool {
        let kind = self.cell_or_wall(x, y, cells).kind;
        kind == Material::Empty as u8 || is_gas(kind)
    }

    /// The lowest open row in a column, near a row.
    fn lowest_open(&self, x: i32, y: i32, cells: &[Cell]) -> i32 {
        let mut row = y;
        while row > 0 && !self.is_open(x, row, cells) {
            row -= 1;
        }
        while row < y + 6 && self.is_open(x, row + 1, cells) {
            row += 1;
        }
        row
    }

    /// Everything a splash has in the air moves on, and what is due goes up. Its own step, after the movers:
    /// a sheet of water holds together only if each cell of it moves whatever its neighbours have done. Every
    /// move trades places with air or a gas, so nothing is made or lost, and it never draws on the RNG.
    fn throw_splash(&mut self, next: &mut [Cell]) {
        if self.splashes.is_empty() {
            return;
        }
        self.fly_lava(next);
        let thrown: Vec<usize> = (0..next.len()).filter(|&idx| is_water_like(next[idx].kind) && is_airborne(next[idx])).collect();
        let is_ring = |cell: Cell| cell.age as i32 >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS;
        let (mut ring, spray): (Vec<usize>, Vec<usize>) = thrown.into_iter().partition(|&idx| is_ring(next[idx]));
        // What falls goes lowest first and what rises highest first, or each stops against the next.
        let falls = |idx: usize| {
            let t = next[idx].age as i32 % SPRAY_TICKS;
            Spray::of(next[idx]).at(t).1 < Spray::of(next[idx]).at(t - 1).1
        };
        let (falling, rising): (Vec<usize>, Vec<usize>) = spray.into_iter().partition(|&idx| falls(idx));
        for idx in falling.into_iter().rev().chain(rising) {
            self.fly_spray(idx, next);
        }
        // The ring runs from its lowest row up, and in each row the leading cell goes first.
        ring.sort_by_key(|&idx| {
            let x = self.xy(idx).0;
            (next[idx].age as i32 / SPRAY_TICKS, if next[idx].flags & FLAG_DRIFT_EAST != 0 { -x } else { x })
        });
        for idx in ring {
            self.run_ring(idx, next);
        }
        // Dust that fell in the hole floats up again. Left under the pond, each grain faded into a gap, and a
        // gap under the surface sloshes until it has thrown that whole row away as mist. Not in the tick it is
        // made: what a rock leaves is found where the rock was.
        for idx in self.width as usize..next.len() {
            let above = idx - self.width as usize;
            if next[idx].age == 0 || !(is_mote(next[idx].kind) || is_pebble(next[idx])) {
                continue;
            }
            let x = self.xy(idx).0;
            // Out of lava the pebbles come up as well, or the pool closes over them and they show through it. Only
            // a lone one: a floor or a ledge is new stone too, for its first ten seconds.
            let lone = is_mote(next[idx].kind) || self.is_lone(idx, next);
            if is_mote(next[idx].kind) && is_still_water(next[above]) && self.is_calmed(x) || lone && is_still(next[above], true) && self.is_heaving(x) {
                next.swap(idx, above);
            }
        }
        // Then the pond finds its level, an eighth of it a tick. Water that cannot fall only shuffles to and fro,
        // so the bumps and gaps would stay, each throwing mist until its whole row was gone.
        let level: Vec<(i32, i32)> = self.splashes.iter().filter(|s| !s.lava && !s.sprung && s.beat >= SPLASH_LEVELS).map(|s| (s.x, s.beat)).collect();
        for idx in 0..next.len() {
            let (x, y) = self.xy(idx);
            if level.iter().any(|(at, beat)| (at - x).abs() <= SPLASH_CALMS && (x + beat) % 8 == 0)
                && is_still_water(next[idx])
                && self.is_open(x, y - 1, next)
            {
                self.find_level(idx, next);
            }
        }
        let mut splashes = std::mem::take(&mut self.splashes);
        for splash in &mut splashes {
            self.raise_splash(splash, next);
            splash.beat += 1;
        }
        splashes.retain(|splash| splash.beat < SPLASH_LASTS);
        self.splashes = splashes;
    }

    /// What is due to go up this tick leaves the pond.
    fn raise_splash(&self, splash: &mut Splash, next: &mut [Cell]) {
        let Splash { x, y, beat, lava, big, .. } = *splash;
        let flags = FLAG_AIRBORNE | if big { FLAG_BIG_SPLASH } else { 0 };
        let mut dug = if lava { splash.dug } else { beat * 11 };
        let row = beat - RING_LATE;
        if !lava && (0..RING_LASTS.len() as i32).contains(&row) {
            for (off, high) in RING_SHAPE.iter().enumerate() {
                for way in [1, -1] {
                    if row >= high + if big { 1 } else { 0 } {
                        continue;
                    }
                    let cx = x + way * (off as i32 + if big { 8 } else { 5 });
                    let cy = self.lowest_open(cx, y, next);
                    dug += 1;
                    if splash.holds(cx, y) && is_water_like(self.cell_or_wall(cx, cy + 1, next).kind) {
                        let mark = (SPRAY_RING * SPRAY_ROWS + row) * SPRAY_TICKS + row;
                        self.lift_splash(splash, dug, (cx, cy), mark, flags | if way > 0 { FLAG_DRIFT_EAST } else { 0 }, next);
                    }
                }
            }
        }
        let waiting = std::mem::take(&mut splash.waiting);
        // The crown and the strings leave enough for the blobs still to come.
        let blobs = waiting.iter().filter(|spray| lava && spray.is_lump()).count() as i32;
        let mut spare = if lava { self.lava_to_throw(splash, next) - blobs } else { 0 };
        for spray in waiting {
            let t = beat - spray.late;
            if t < 1 {
                splash.waiting.push(spray);
                continue;
            }
            if spray.up <= 2 * spray.fall * t {
                continue; // It would be coming down by now.
            }
            let (out, up) = spray.at(t);
            let (cx, cy) = (x + spray.foot + out, y - up);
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
            if !self.lift_splash(splash, dug, at, mark, flags, next) {
                splash.waiting.push(spray);
            }
        }
        splash.dug = dug;
    }

    /// Whether nothing solid stands between two cells.
    fn is_clear(&self, from: (i32, i32), to: (i32, i32), lava: bool, next: &[Cell]) -> bool {
        let (dx, dy) = (to.0 - from.0, to.1 - from.1);
        let steps = dx.abs().max(dy.abs());
        (1..=steps).all(|step| {
            let x = from.0 + (2 * dx * step + steps).div_euclid(2 * steps);
            let y = from.1 + (2 * dy * step + steps).div_euclid(2 * steps);
            gives_way(self.cell_or_wall(x, y, next), lava)
        })
    }

    /// One cell of water or lava out of the bowl round a strike, up to an open cell in the air.
    fn lift_splash(&self, splash: &Splash, dug: i32, to: (i32, i32), mark: i32, flags: u16, next: &mut [Cell]) -> bool {
        if !self.is_open(to.0, to.1, next) {
            return false;
        }
        let lava = splash.lava;
        for tries in 0..if lava { 24 } else { 12 } {
            let x = splash.x + bowl_column(splash.bowl(), dug + tries);
            // Not out of the next pool, over the wall between them.
            if !splash.holds(x, splash.y) {
                continue;
            }
            for y in splash.y - 2..splash.y + if lava { 11 } else { 8 } {
                let cell = self.cell_or_wall(x, y, next);
                if is_still(cell, lava) && (lava && splash.size == 1 || is_still(self.cell_or_wall(x, y + 1, next), lava)) {
                    let (from, to) = (self.idx(x as u32, y as u32), self.idx(to.0 as u32, to.1 as u32));
                    next.swap(from, to);
                    next[to].age = mark as u16;
                    // A blob that has not melted in yet is marked with the bit a whole shower is.
                    next[to].flags = next[to].flags & !FLAG_BIG_SPLASH | flags;
                    return true;
                }
                // It is dug from under the rocks and what they burn, but not from under a bank.
                if !gives_way(cell, lava) {
                    break;
                }
            }
        }
        false
    }

    /// One cell of a splash on its way up or down. It goes past what the shower has in the air, and comes down on
    /// anything else.
    fn fly_spray(&self, idx: usize, next: &mut [Cell]) {
        let (x, y) = self.xy(idx);
        let t = next[idx].age as i32 % SPRAY_TICKS;
        let spray = Spray::of(next[idx]);
        let ((was_out, was_up), (out, up)) = (spray.at(t - 1), spray.at(t));
        let (dx, dy) = (out - was_out, was_up - up);
        let steps = dx.abs().max(dy.abs());
        let (mut to, mut lands) = (idx, t >= SPRAY_TICKS - 2);
        for step in 1..=steps {
            let nx = x + (2 * dx * step + steps).div_euclid(2 * steps);
            let ny = y + (2 * dy * step + steps).div_euclid(2 * steps);
            let there = self.cell_or_wall(nx, ny, next);
            if self.is_open(nx, ny, next) {
                to = self.idx(nx as u32, ny as u32);
            } else if !(is_airborne(there) || there.kind == Material::Meteor as u8 || lies_loose(there) && (dy < 0 || !is_pebble(there))) {
                lands = true;
                break;
            }
        }
        next.swap(idx, to);
        if lands {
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
            let due = |splash: &&Splash| splash.lava && splash.beat == t + spray.late;
            let place = |splash: &Splash| {
                let spray = splash.fit(spray);
                let (out, up) = spray.at(t);
                (splash.x + spray.foot + out - x, splash.y - up - y)
            };
            let from = self.splashes.iter().filter(due).min_by_key(|splash| place(splash).0.abs());
            let (dx, dy) = from.map_or((0, 0), place);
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
            // Another cell of the splash can be there already, and where it was. As many were lifted as are set
            // down, so some place they left is free: the nearest, and next tick it is where it should be.
            let free = |&left: &usize| next[left].is_empty();
            let far = |&left: &usize| (self.xy(left).0 - x).abs() + (self.xy(left).1 - y).abs();
            let to = to.or_else(|| lifted.iter().map(|&(left, _)| left).filter(free).min_by_key(far)).unwrap_or(idx);
            if is_mote(next[to].kind) || is_gas(next[to].kind) {
                next[idx] = next[to];
            }
            next[to] = cell;
            if lands {
                self.land_lava(to, from, next);
            }
        }
    }

    /// Whether thrown lava can be set down in a cell. It swallows flame and sparks, and a mote, smoke or steam goes
    /// where it came from.
    fn has_room(&self, x: i32, y: i32, from: usize, next: &[Cell]) -> bool {
        let kind = self.cell_or_wall(x, y, next).kind;
        let swallows = [Material::Empty, Material::Fire, Material::Spark].iter().any(|&eaten| eaten as u8 == kind);
        swallows || (is_mote(kind) || is_gas(kind)) && next[from].is_empty()
    }

    /// Thrown lava is down. In the pool it is lava again, even where the splash has bared the bed, and anywhere
    /// else a skin of rock closes over it: so a splash sets fire to nothing round the pool.
    fn land_lava(&self, idx: usize, from: Option<&Splash>, next: &mut [Cell]) {
        // Straight down, or it hangs over the hole it left: lava falls slowly.
        let (x, top) = self.xy(idx);
        let mut y = top;
        for row in top + 1.. {
            let there = self.cell_or_wall(x, row, next);
            if self.is_open(x, row, next) {
                y = row;
            } else if is_still(there, true) || !(lies_loose(there) || is_airborne(there) || there.kind == Material::Meteor as u8) {
                break;
            }
        }
        let to = self.idx(x as u32, y as u32);
        next.swap(idx, to);
        // What it comes down on can be a pebble or dust lying in the pool, which is not the bank.
        let under = self.cell_or_wall(x, y + 1, next);
        let rubble = if lies_loose(under) || under.kind == Material::Lava as u8 { LAVA_HEAP } else { 0 };
        let pool = from.filter(|splash| splash.holds(x, y + 1 + rubble));
        if pool.is_none() && !is_still(under, true) {
            next[to] = Cell::new(Material::Stone as u8, next[to].variant, 0);
            next[to].flags = FLAG_SCORCHED;
            return;
        }
        let place = next[to].age as i32 / SPRAY_TICKS;
        next[to].age = 0;
        next[to].flags &= !(FLAG_AIRBORNE | FLAG_DRIFT_EAST | FLAG_BIG_SPLASH);
        // The head of a blob, not its string.
        let blob = LAVA_BLOBS.get((place / SPRAY_ROWS - LAVA_CROWN) as usize);
        if blob.is_some_and(|blob| lump_cell(blob.3, place % SPRAY_ROWS).is_some()) {
            next[to].flags |= FLAG_LUMP;
        }
        let Some(splash) = pool else { return };
        let above = |x: i32, y: i32| splash.y - splash.heap(x) - y;
        // To the nearest column with room, or if there is none the lowest.
        let mut best = (above(x, y).max(0), to);
        for off in 1..splash.reach[0] + splash.reach[1] + 1 {
            for cx in [x + off, x - off] {
                let cy = self.lowest_open(cx, splash.y, next);
                if best.0 > 0 && splash.holds(cx, splash.y) && self.is_open(cx, cy, next) && above(cx, cy) < best.0 {
                    best = (above(cx, cy), self.idx(cx as u32, cy as u32));
                }
            }
        }
        next.swap(to, best.1);
    }

    /// One cell of the ring, running out over the pond. At the bank it is the pond's again.
    fn run_ring(&self, idx: usize, next: &mut [Cell]) {
        let (x, y) = self.xy(idx);
        let t = next[idx].age as i32 % SPRAY_TICKS;
        let row = (next[idx].age as i32 / SPRAY_TICKS - SPRAY_RING * SPRAY_ROWS).clamp(0, RING_LASTS.len() as i32 - 1);
        let way = if next[idx].flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        let nx = x + way * if t % 3 == 0 { 1 } else { 2 };
        let ny = self.lowest_open(nx, y, next);
        let afloat = self.is_open(nx, ny, next) && y - ny <= 3 && is_water_like(self.cell_or_wall(nx, ny + 1, next).kind);
        let to = if afloat { self.idx(nx as u32, ny as u32) } else { idx };
        next.swap(idx, to);
        if !afloat || t > RING_LASTS[row as usize] {
            self.land_water(to, next);
        }
    }

    /// Thrown water is down.
    fn land_water(&self, idx: usize, next: &mut [Cell]) {
        next[idx].age = 0;
        next[idx].flags &= !(FLAG_AIRBORNE | FLAG_DRIFT_EAST | FLAG_BIG_SPLASH);
        self.find_level(idx, next);
    }

    /// Water lying on a pond goes to the nearest dip in the surface below it, if there is one. Violet stays
    /// where it is, and the water under it goes instead, or a splash strews one patch of it along both banks.
    /// Where it is violet a long way down, violet goes, or an all-violet pond never lies flat and mists away.
    ///
    /// It gets past one cell of bank, as water does (`update_liquid` hops two). When a splash draws the surface
    /// down, the pockets inside a mossy bank run dry, and each one left empty went on leaking the pond away.
    fn find_level(&self, idx: usize, next: &mut [Cell]) {
        let (x, y) = self.xy(idx);
        if !is_still_water(self.cell_or_wall(x, y + 1, next)) {
            return;
        }
        let violet = |row: i32| self.cell_or_wall(x, row, next).kind == Material::Moonwater as u8;
        let under = (y..y + 9).find(|&row| !violet(row)).filter(|&row| {
            let cell = self.cell_or_wall(x, row, next);
            cell.kind == Material::Water as u8 && !is_airborne(cell)
        });
        let water = self.idx(x as u32, under.unwrap_or(y) as u32);
        let mut shut = [0; 2];
        for off in 1..self.width as i32 {
            for (side, way) in [1, -1].into_iter().enumerate() {
                let cx = x + way * off;
                if shut[side] > 1 {
                    continue;
                }
                if !self.is_open(cx, y + 1, next) {
                    shut[side] = if is_water_like(self.cell_or_wall(cx, y + 1, next).kind) { 0 } else { shut[side] + 1 };
                    continue;
                }
                shut[side] = 0;
                let cy = self.lowest_open(cx, y + 1, next);
                if !self.is_open(cx, cy + 1, next) {
                    next.swap(idx, water);
                    next.swap(idx, self.idx(cx as u32, cy as u32));
                    return;
                }
            }
        }
    }

    /// The ink a grain of stardust gives the water at column `x` when it turns it to moonwater. It comes
    /// out of the grain's own energy, so a grain can only ever give what it has: dust never expires, and
    /// one grain left floating on a pond would otherwise feed it for ever.
    fn ink_for(&self, x: u32, variant: u8, energy: u16) -> u16 {
        // Which column of the three moves on every few seconds, and from one three to the next.
        let wisp = x % INK_APART == (x / INK_APART + self.tick_count / 64) * 2 % INK_APART;
        let ink = if wisp { INK_WISP - INK_VARIES * (variant & 7) as u16 } else { INK_FILM };
        ink.min(energy)
    }

    /// Violet sinks through a pond in wisps, like ink dropped in water
    /// (`docs/decisions/0038-ink-in-the-pond.md`). Every cell it turns costs one ink, so a dab spreads so
    /// far and stops. Its own step, after everything has moved, because ink passes between cells: spent
    /// in the reaction pass it would be read from `old` by one cell and taken from `next` by another.
    ///
    /// With no ink on the board it never draws on the RNG.
    fn sink_ink(&mut self, cells: &mut [Cell]) {
        let inked: Vec<usize> = (0..cells.len()).filter(|&idx| ink_in(cells[idx]) > 0 && !is_airborne(cells[idx])).collect();
        for idx in inked {
            let ink = ink_in(cells[idx]);
            let (x, y) = self.xy(idx);
            let sinking = ink > INK_POOLS;
            let (dx, dy) = if sinking {
                if !self.chance(INK_SINKS) {
                    continue;
                }
                if self.chance(INK_BENDS) {
                    let bend = if (ink as i32 / INK_CURL as i32 + x / 40) % 2 == 0 { 1 } else { -1 };
                    (bend, if self.chance(INK_DRIFTS_LEVEL) { 0 } else { 1 })
                } else {
                    (0, 1)
                }
            } else {
                if !self.chance(INK_SPREADS) {
                    continue;
                }
                let way = if self.chance(2) { 1 } else { -1 };
                if self.chance(2) { (way, 0) } else { (0, way) }
            };
            // The edge of the board stops a wisp as a wall does.
            let inside = self.in_bounds(x + dx, y + dy);
            let to = if inside { self.idx((x + dx) as u32, (y + dy) as u32) } else { idx };
            let there = if inside { cells[to] } else { Cell::empty() };
            if is_airborne(there) {
                continue; // Water in the air takes no ink until it is down.
            } else if there.kind == Material::Water as u8 {
                let passed = if sinking { ink - 1 - INK_TRAIL } else { (ink - 1) / 2 };
                cells[to] = Cell::new(Material::Moonwater as u8, there.variant, MOONWATER_CHARGED + passed);
                cells[to].flags = FLAG_COSMIC | FLAG_INK | there.flags & FLAG_SPRING_WATER;
                cells[idx].energy -= passed + 1;
            } else if there.kind == Material::Moonwater as u8 {
                let held = ink_in(there);
                let passed = if !sinking {
                    ink.saturating_sub(held) / 2
                } else if held <= INK_POOLS {
                    (ink - INK_TRAIL).min(INK_HOLDS - held)
                } else {
                    0
                };
                if passed > 0 {
                    cells[to].energy = MOONWATER_CHARGED + held + passed;
                    cells[to].flags |= FLAG_INK;
                    cells[idx].energy -= passed;
                }
            } else if sinking && self.chance(INK_STOPS) {
                // It has come up against the bottom, or a stone on the way down.
                cells[idx].energy = MOONWATER_CHARGED + INK_POOLS;
            }
        }
    }

    /// Heat spreads through water (`HEAT_SHARE`), as the tick's last step: each water cell
    /// takes `(theirs - its) / HEAT_SHARE` from every water neighbour, all read from the tick's
    /// final energies, so what one cell takes another gives, exactly, and nothing else spends
    /// that heat at the same time. It first ran inside the reaction pass, reading `old` while a
    /// vent or the chill debited `next`, so a lone hot cell gave away heat it had already spent
    /// and the clamp at zero kept it: 255 vented to 215, and its neighbours ended with 248.
    fn share_heat(&self, cells: &mut [Cell]) {
        let water = Material::Water as u8;
        let energy: Vec<u16> = cells.iter().map(|cell| cell.energy).collect();
        for idx in 0..cells.len() {
            if cells[idx].kind != water {
                continue;
            }
            let (x, y) = self.xy(idx);
            let own = energy[idx] as i32;
            let mut flow = 0;
            for dy in -1..=1 {
                for dx in -1..=1 {
                    if (dx != 0 || dy != 0) && self.in_bounds(x + dx, y + dy) {
                        let nidx = self.idx((x + dx) as u32, (y + dy) as u32);
                        if cells[nidx].kind == water {
                            flow += (energy[nidx] as i32 - own) / HEAT_SHARE;
                        }
                    }
                }
            }
            if flow != 0 {
                cells[idx].energy = (own + flow).clamp(0, 255) as u16;
            }
        }
    }

    /// One step of the slow world: the changes a terrarium makes while nobody is
    /// watching it.
    ///
    /// Runs only when the player returns, on a clock derived from how long they were away, and
    /// **never during play**. A slow step is deliberately not a slow tick: it is a small set of
    /// transformations each too consequential to fire while watched, and none of them edits
    /// something the player BUILT — a scene of bare walls, dry sand and glass comes back
    /// byte-identical. ("Living" is not the line: a flooded lake bed is not alive, and nobody built
    /// it.)
    ///
    /// Why absence needs a unit of its own, and the curve that converts hours into
    /// steps, both live in `app/src/slowWorld.ts`, which owns the absence policy for
    /// the app and the harness alike. `wakeTerrarium` there is also what guarantees
    /// these steps land BEFORE the tick catch-up, so the conditions they create get
    /// played forward and arrive as a garden rather than as a diff.
    pub fn slow_step(&mut self) {
        let old = self.cells.clone();
        let mut next = old.clone();

        for idx in 0..old.len() {
            let cell = old[idx];

            // The hearth goes back to the ground. Cold char left standing in the
            // open crumbles into fresh soil, so a fire you burned out last night is
            // a bed you can plant in tomorrow. Char under water is spared: a
            // quenched hearth is a deliberate look, and running water already has
            // its own rule for washing char away.
            if cell.kind == Material::Ember as u8 {
                if cell.energy < COLD_CHAR_ENERGY
                    && cell.flags & FLAG_WET == 0
                    && self.chance(SLOW_CHAR_SETTLES)
                {
                    next[idx] = Cell::new(Material::Soil as u8, cell.variant, 0);
                }
                continue;
            }

            // Sediment turns to rock, closing the roster's loop: lava cools to stone, running water
            // wears stone to sand, heat fuses sand to glass, a meteor shatters glass back to sand,
            // and sand lying under its own deposit at the bottom of standing water compacts into
            // sandstone while you are away.
            //
            // "At the bottom of standing water", not "wet", and that is a measured choice: water
            // does not soak down through a sand bed in this sim. On a real pond only the top two to
            // five rows ever carry the wet flag and the deep bed stays dry, so a wetness test
            // either fires on a handful of cells (wet AND covered) or caps loose sand with a stone
            // lid (wet at all). The deposit's position under the water is what matters, which is
            // also the true geology: a lake bed, not a beach.
            //
            // The cover requirement leaves the topmost layer loose, so a compacted bed keeps
            // a sand floor on top of it. And a dry dune can never qualify — the sand castle
            // you left on the shelf comes back as sand. Only a flooded deposit changes.
            if cell.kind == Material::Sand as u8 {
                if self.under_standing_water(idx, &old) && self.chance(SLOW_SAND_COMPACTS) {
                    next[idx] = Cell::new(Material::Stone as u8, cell.variant, cell.energy);
                    next[idx].flags = (cell.flags & FLAG_WET) | FLAG_BEDDED;
                }
                continue;
            }

            // A spent seed head sows. The crown drops a seed clear of its own shadow,
            // so a garden walks across the tray over successive visits instead of
            // standing exactly where it was planted forever. The seed inherits the
            // damp of the ground it lands in, which is what decides whether it comes
            // up: a garden you keep watered spreads, a dry one holds still.
            //
            // "Spent" is age plus an empty budget, NOT the absence of petals: crowns run to energy
            // 0 by ~1200 ticks, but a head almost always keeps one stubborn petal that never meets
            // the shed rule's own energy test, so a bare-crown check would almost never fire.
            if cell.kind == Material::Flower as u8
                && cell.flags & FLAG_ROOTED != 0
                && is_spent(cell)
                && self.chance(SLOW_SEED_SCATTERS)
            {
                let site = self.scatter_site(idx, cell.variant, &old, &next);
                if let Some(site) = site {
                    let below = site + self.width as usize;
                    let ground = old[below];
                    let damp = ground.flags & FLAG_WET != 0 || ground.energy > SOIL_DAMP_ENERGY;
                    // The seed works its way down to ground. A watered bed is a solid moss carpet
                    // within about twenty seconds of play, and moss does not root a seed, so a sown
                    // seed landing on it would sit there as an inert grain forever. So the landing
                    // displaces that one patch of carpet back to the soil under it, carrying the
                    // moss's moisture down with it. One cell per seed: this opens a planting hole,
                    // it does not strip a carpet the player grew.
                    if ground.kind == Material::Moss as u8 {
                        next[below] = Cell::new(Material::Soil as u8, ground.variant, ground.energy);
                        next[below].flags = ground.flags & (FLAG_WET | FLAG_COSMIC);
                    }
                    next[site] = Cell::new(Material::Seed as u8, cell.variant, 0);
                    next[site].flags =
                        (cell.flags & FLAG_COSMIC) | if damp { FLAG_WET } else { 0 };
                }
            }
        }

        self.cells = next;
    }

    /// Sand covered by at least one layer of its own deposit, in a deposit whose top is
    /// under standing water. Scans straight up through sand and BEDDED stone — sandstone
    /// already formed above still counts as overburden — and asks what it meets first.
    /// Reads `old` only, so a cell compacting this step cannot change what its neighbours
    /// see.
    ///
    /// Plain stone ends the scan, and that is the construction guard rather than a detail. Counting
    /// every stone as deposit would let water resting on a painted stone lid petrify the dry sand
    /// sealed under it, sand that never touched water. A lid is something somebody built; only rock
    /// the lake itself laid down is part of the lake bed.
    fn under_standing_water(&self, idx: usize, old: &[Cell]) -> bool {
        let (x, y) = self.xy(idx);
        let mut cover = 0;
        let mut ny = y - 1;
        while ny >= 0 {
            let above = old[self.idx(x as u32, ny as u32)];
            let kind = above.kind;
            if kind == Material::Sand as u8
                || (kind == Material::Stone as u8 && above.flags & FLAG_BEDDED != 0)
            {
                cover += 1;
                ny -= 1;
                continue;
            }
            return cover > 0 && is_water_like(kind);
        }
        false
    }

    /// Somewhere a scattered seed could actually come up: open air resting on soil
    /// or moss, searched outward from the parent. Every offset clears
    /// `PLANT_SPACING`, because a seed dropped inside the parent's shadow can never
    /// germinate and would only litter the bed with grains that do nothing.
    fn scatter_site(&self, idx: usize, variant: u8, old: &[Cell], next: &[Cell]) -> Option<usize> {
        let (x, y) = self.xy(idx);
        let start = variant as usize % SCATTER_OFFSETS.len();
        for step in 0..SCATTER_OFFSETS.len() {
            let dx = SCATTER_OFFSETS[(start + step) % SCATTER_OFFSETS.len()];
            let nx = x + dx;
            if !self.in_bounds(nx, y) {
                continue;
            }
            for ny in y..(y + SCATTER_REACH).min(self.height as i32 - 1) {
                if ny < 0 {
                    continue;
                }
                let site = self.idx(nx as u32, ny as u32);
                let below = self.idx(nx as u32, (ny + 1) as u32);
                let ground = old[below].kind;
                if old[site].kind == Material::Empty as u8
                    && next[site].kind == Material::Empty as u8
                    && (ground == Material::Soil as u8 || ground == Material::Moss as u8)
                {
                    return Some(site);
                }
            }
        }
        None
    }
}

#[no_mangle]
pub extern "C" fn universe_new(width: u32, height: u32, seed: u32) -> *mut Universe {
    Box::into_raw(Box::new(Universe::new(width, height, seed)))
}

#[no_mangle]
pub unsafe extern "C" fn universe_free(ptr: *mut Universe) {
    if !ptr.is_null() {
        drop(Box::from_raw(ptr));
    }
}

#[no_mangle]
pub unsafe extern "C" fn universe_width(ptr: *const Universe) -> u32 {
    ptr.as_ref().map_or(0, Universe::width)
}

#[no_mangle]
pub unsafe extern "C" fn universe_height(ptr: *const Universe) -> u32 {
    ptr.as_ref().map_or(0, Universe::height)
}

#[no_mangle]
pub unsafe extern "C" fn universe_tick_count(ptr: *const Universe) -> u32 {
    ptr.as_ref().map_or(0, Universe::tick_count)
}

#[no_mangle]
pub extern "C" fn universe_cell_stride() -> u32 {
    Universe::cell_stride()
}

#[no_mangle]
pub unsafe extern "C" fn universe_cells_ptr(ptr: *const Universe) -> *const Cell {
    ptr.as_ref()
        .map(Universe::cells_ptr)
        .unwrap_or(std::ptr::null())
}

#[no_mangle]
pub unsafe extern "C" fn universe_cells_byte_len(ptr: *const Universe) -> u32 {
    ptr.as_ref().map_or(0, Universe::cells_byte_len)
}

#[no_mangle]
pub unsafe extern "C" fn universe_clear(ptr: *mut Universe) {
    if let Some(universe) = ptr.as_mut() {
        universe.clear();
    }
}

#[no_mangle]
pub unsafe extern "C" fn universe_paint(
    ptr: *mut Universe,
    x: i32,
    y: i32,
    radius: u32,
    material: u8,
    density: u32,
) {
    if let Some(universe) = ptr.as_mut() {
        universe.paint(x, y, radius, material, density);
    }
}

#[no_mangle]
pub unsafe extern "C" fn universe_tick(ptr: *mut Universe) {
    if let Some(universe) = ptr.as_mut() {
        universe.tick();
    }
}

#[no_mangle]
pub unsafe extern "C" fn universe_slow_step(ptr: *mut Universe) {
    if let Some(universe) = ptr.as_mut() {
        universe.slow_step();
    }
}

#[no_mangle]
pub unsafe extern "C" fn universe_load_cells(
    ptr: *mut Universe,
    data_ptr: *const u8,
    data_len: u32,
) -> u32 {
    if ptr.is_null() || data_ptr.is_null() {
        return 0;
    }
    let data = slice::from_raw_parts(data_ptr, data_len as usize);
    ptr.as_mut()
        .map(|universe| universe.load_cells(data) as u32)
        .unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn alloc(len: u32) -> *mut u8 {
    let mut buffer = Vec::<u8>::with_capacity(len as usize);
    let ptr = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    ptr
}

#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: u32) {
    if !ptr.is_null() {
        drop(Vec::from_raw_parts(ptr, 0, len as usize));
    }
}

impl Universe {
    fn idx(&self, x: u32, y: u32) -> usize {
        (y * self.width + x) as usize
    }

    fn xy(&self, idx: usize) -> (i32, i32) {
        ((idx as u32 % self.width) as i32, (idx as u32 / self.width) as i32)
    }

    fn in_bounds(&self, x: i32, y: i32) -> bool {
        x >= 0 && y >= 0 && x < self.width as i32 && y < self.height as i32
    }

    fn rand(&mut self) -> u32 {
        let mut x = self.rng;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng = x.max(1);
        self.rng
    }

    fn chance(&mut self, n: u32) -> bool {
        n > 0 && self.rand() % n == 0
    }

    fn variant_for(&mut self, x: u32, y: u32, material: u8) -> u8 {
        let mix = x
            .wrapping_mul(73856093)
            .wrapping_add(y.wrapping_mul(19349663))
            .wrapping_add((material as u32).wrapping_mul(83492791))
            .wrapping_add(self.rng);
        (mix % 8) as u8
    }

    fn bottom_up_indices(&self) -> Vec<usize> {
        let mut indices = Vec::with_capacity(self.cells.len());
        let flip = self.tick_count % 2 == 1;
        for y in (0..self.height).rev() {
            if flip {
                for x in (0..self.width).rev() {
                    indices.push(self.idx(x, y));
                }
            } else {
                for x in 0..self.width {
                    indices.push(self.idx(x, y));
                }
            }
        }
        indices
    }

    fn top_down_indices(&self) -> Vec<usize> {
        let mut indices = Vec::with_capacity(self.cells.len());
        let flip = self.tick_count % 2 == 0;
        for y in 0..self.height {
            if flip {
                for x in (0..self.width).rev() {
                    indices.push(self.idx(x, y));
                }
            } else {
                for x in 0..self.width {
                    indices.push(self.idx(x, y));
                }
            }
        }
        indices
    }

    fn age_and_decay(&self, cells: &mut [Cell]) {
        // A bud waiting its turn keeps its budget. Read before the pass, which changes no
        // Flower's kind or flags, and no cell's energy before its own turn.
        let waiting: Vec<bool> = (0..cells.len()).map(|idx| self.is_waiting_bud(idx, cells)).collect();
        for (idx, cell) in cells.iter_mut().enumerate() {
            if cell.kind == Material::Empty as u8 {
                continue;
            }
            cell.age = cell.age.saturating_add(1);
            let drain = match cell.kind {
                x if x == Material::Fire as u8 => 3,
                x if x == Material::Ember as u8 => 2,
                x if x == Material::Pollen as u8 => 2,
                x if x == Material::Water as u8 => 2,
                x if x == Material::Steam as u8 => 2,
                x if x == Material::Smoke as u8 => 1,
                x if x == Material::Stardust as u8 => 1,
                x if x == Material::Soil as u8 => 1,
                x if x == Material::Seed as u8 => 1,
                x if x == Material::Moss as u8 => 1,
                x if x == Material::Fungus as u8 => 1,
                x if x == Material::Flower as u8 => 1,
                _ => 0,
            } + if cell.flags & FLAG_FROZEN != 0 { 1 } else { 0 }
                + if cell.flags & FLAG_WET != 0 && is_absorbent(cell.kind) { 1 } else { 0 };
            // A bloom's whole arc ticks down on BLOOM_CLOCK, so its budget can stay a
            // small number the save format already accepts while still lasting long
            // enough to watch it open, dust the air with pollen, and finally wilt.
            //
            // The phase comes from the cell's OWN age, not the global tick count. Cell
            // age is saved with the scene; the tick count is not restored on load, so a
            // global phase would silently shift a loaded bloom's arc.
            //
            // The environmental drains ride the same slow clock deliberately. A bloom in
            // a watered garden is usually wet, and Flower is absorbent, so letting the
            // wet drain run at full rate would collapse the whole arc back to the few
            // seconds this change exists to fix.
            let drain = if cell.kind == Material::Flower as u8 && (cell.age % BLOOM_CLOCK != 0 || waiting[idx]) {
                0
            } else {
                drain
            };
            // Water holds its heat (`WATER_CHILL`). On the global clock, not the cell's age:
            // age saturates at 65535 here and wraps in the JS mirror, so an hour-old pond
            // keyed on age would stop cooling in one engine and not the other.
            let drain = if cell.kind == Material::Water as u8 && self.tick_count % WATER_CHILL != 0 {
                0
            } else {
                drain
            };
            let drain = if cell.kind == Material::Ember as u8
                && (EMBER_CRACK_FLOOR..=90).contains(&cell.energy)
                && self.tick_count % EMBER_CRACK_CLOCK != 0
                && ember_crack(idx as u32 % self.width, idx as u32 / self.width)
            {
                0
            } else {
                drain
            };
            cell.energy = cell.energy.saturating_sub(drain);
            if cell.energy == 0 {
                if cell.flags & FLAG_FROZEN != 0 {
                    cell.flags = thawed_flags(cell.kind, cell.flags);
                } else {
                    cell.flags &= !(FLAG_WET | FLAG_COSMIC);
                }
            }

            if cell.kind == Material::Steam as u8 && cell.flags & FLAG_PUFF != 0 && cell.energy == 0 {
                // A puff fades without a trace: it is vapour a wisp spread into, never water.
                *cell = Cell::empty();
            } else if cell.kind == Material::Steam as u8 && cell.age > 150 {
                // A quarter of expiring steam condenses back into a falling droplet.
                *cell = if cell.variant & 3 == 0 {
                    Cell::new(Material::Water as u8, cell.variant, 26)
                } else {
                    Cell::empty()
                };
            } else if (cell.kind == Material::Smoke as u8 && cell.age > 180)
                || (cell.kind == Material::Pollen as u8 && cell.age > 140)
                || (cell.kind == Material::Spark as u8 && cell.age > 60)
                || (cell.kind == Material::Fire as u8 && cell.age > 90 && cell.energy < 24)
            {
                *cell = Cell::empty();
            }
        }
    }

    fn apply_reactions(&mut self, old: &[Cell], next: &mut [Cell]) {
        for idx in 0..old.len() {
            let cell = old[idx];
            if cell.is_empty() {
                continue;
            }
            let (x, y) = self.xy(idx);
            let neighbors = self.neighbor_indices(x, y);
            match cell.kind {
                x if x == Material::Wellspring as u8 => {
                    let chilled = neighbors
                        .iter()
                        .any(|&nidx| old[nidx].kind == Material::Ice as u8);
                    let remembered = cell.energy;
                    let taught = cell.flags & FLAG_TAUGHT != 0;
                    if remembered == 0 {
                        // An unattuned wellspring drinks the identity of the first source
                        // material that touches it, consuming that cell.
                        for nidx in neighbors {
                            let other = old[nidx];
                            if is_wellspring_source(other.kind)
                                && next[idx].kind == Material::Wellspring as u8
                            {
                                next[idx].energy = other.kind as u16;
                                if next[nidx].kind == other.kind {
                                    next[nidx] = Cell::empty();
                                }
                                break;
                            }
                        }
                    } else if !taught && self.learn_or_adopt(idx, remembered, chilled, &neighbors, old, next) {
                        // Learned or took up a lesson this tick; it holds still while it does.
                    } else if chilled {
                        // Stilled by the ice. A taught cell holds its lesson and restarts its
                        // hold; an untaught one is still listening.
                        if taught && next[idx].kind == Material::Wellspring as u8 {
                            next[idx].age = 0;
                        }
                    } else if is_wellspring_source(remembered as u8) {
                        // A taught cell pours its lesson as soon as it is free, but keeps the latch
                        // for LESSON_HOLD ticks more. Letting go the moment the ice leaves is a
                        // relapse: a pool still freezing outward chills the cell again, its old
                        // water now counts as new, and it learns that back.
                        if taught && cell.age >= LESSON_HOLD && next[idx].kind == Material::Wellspring as u8 {
                            next[idx].flags &= !FLAG_TAUGHT;
                        }
                        // Attuned: pour the remembered material, feeding THROUGH its own
                        // body rather than only into a bare face. The source guard rejects
                        // out-of-range ids from imported scenes.
                        //
                        // A spring submerges itself within seconds, and an adjacent-empty rule then
                        // blocks every face and stops the source dead: it holds 3-4 cells of
                        // standing water and waters nothing else. Raising the rate alone changes
                        // nothing, because the faces are the limit, not the odds; walking past its
                        // own material to the edge of the pool is what lets it pump.
                        //
                        // No output cap here: one that rested once a 5x5 held enough of its
                        // own material changed no scene's outcome. A spring is bounded by its
                        // liquid's own sink instead: a full lake of its water mists (`SPRINGS_HOLD`),
                        // deep lava cools (`LAVA_DEEP_COOLS`) and spring-poured oil fades
                        // (`OIL_SPRING_FADES`). `npm run water:budget` measures all three.
                        let (cx, cy) = self.xy(idx);
                        let source = cell.energy as u8;
                        for (dx, dy) in [(0, -1), (-1, 0), (1, 0), (0, 1)] {
                            let mut target = None;
                            for step in 1..=WELLSPRING_REACH {
                                let (nx, ny) = (cx + dx * step, cy + dy * step);
                                if !self.in_bounds(nx, ny) {
                                    break;
                                }
                                let nidx = self.idx(nx as u32, ny as u32);
                                if old[nidx].is_empty() && next[nidx].is_empty() {
                                    target = Some(nidx);
                                    break;
                                }
                                if old[nidx].kind != source {
                                    break;
                                }
                            }
                            // The roll happens only once a target exists, in both engines,
                            // or the two RNG streams part company.
                            if let Some(nidx) = target {
                                if self.chance(WELLSPRING_POUR) {
                                    let variant = (self.rand() & 3) as u8;
                                    next[nidx] = Cell::new(source, variant, starting_energy(source));
                                    if source == Material::Oil as u8 {
                                        next[nidx].flags = FLAG_SPRING_OIL;
                                    } else if is_water_like(source) {
                                        next[nidx].flags = FLAG_SPRING_WATER;
                                    }
                                }
                            }
                        }
                    }
                }
                x if x == Material::Wall as u8 => {
                    // Hearth masonry: a wall beside a live flame radiates gentle warmth,
                    // thawing and drying its nook. It only clears flags — a hearth never
                    // ignites anything or creates cells.
                    if cell.flags & FLAG_FROZEN != 0 {
                        continue;
                    }
                    // Warmth CONDUCTS along the masonry: a brick is warm if it touches the flame,
                    // or if it touches a brick that does. That is one cell of reach past contact,
                    // which is what the clause needs: with contact alone, at most one wall cell
                    // ever touches both the flame and the damp, so the nook dries one cell however
                    // eagerly the rule rolls. No amount of rolling fixes reach.
                    //
                    // Not a proximity scan: an isolated brick two cells diagonally from a flame,
                    // across open air, would dry its neighbour like a chimney breast. Requiring the
                    // intervening brick is both truthful and simpler than searching a square.
                    //
                    // THAWING deliberately keeps strict contact. Giving it the same reach melts the
                    // ice around every wall near any flame and fades four unrelated frost
                    // interactions. Radiant warmth drying a damp wall is not the same as heat
                    // enough to melt ice.
                    let is_flame = |other: Cell| {
                        is_hot(other)
                            || (other.kind == Material::Ember as u8 && other.energy > 90)
                    };
                    let touching_flame = neighbors.iter().any(|&nidx| is_flame(old[nidx]));
                    // Written with manual loops rather than `neighbor_indices`, which
                    // allocates: this runs for every wall cell every tick, and a scene can
                    // be mostly wall.
                    let mut hearth = touching_flame;
                    if !hearth {
                        let (wx, wy) = self.xy(idx);
                        'conduct: for dy in -1..=1i32 {
                            for dx in -1..=1i32 {
                                if dx == 0 && dy == 0 {
                                    continue;
                                }
                                let (bx, by) = (wx + dx, wy + dy);
                                if !self.in_bounds(bx, by) {
                                    continue;
                                }
                                if old[self.idx(bx as u32, by as u32)].kind != Material::Wall as u8
                                {
                                    continue;
                                }
                                for fy in -1..=1i32 {
                                    for fx in -1..=1i32 {
                                        let (nx, ny) = (bx + fx, by + fy);
                                        if !self.in_bounds(nx, ny) {
                                            continue;
                                        }
                                        if is_flame(old[self.idx(nx as u32, ny as u32)]) {
                                            hearth = true;
                                            break 'conduct;
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if !hearth {
                        continue;
                    }
                    for nidx in neighbors {
                        let other = old[nidx];
                        if other.flags & FLAG_FROZEN != 0 && touching_flame && self.chance(WALL_THAWS_BY_FLAME) {
                            next[nidx].flags = thawed_flags(other.kind, next[nidx].flags);
                        } else if other.flags & FLAG_WET != 0 && self.chance(WALL_DRIES_BY_FLAME) {
                            next[nidx].flags &= !FLAG_WET;
                        }
                    }
                }
                x if x == Material::Fire as u8 => {
                    let mut dampened = false;
                    for nidx in neighbors {
                        let other = old[nidx];
                        if other.kind == Material::Water as u8 {
                            // Water heats gradually: its energy field is temperature, and a
                            // sustained flame walks it from simmer to a boil-off into steam.
                            dampened = true;
                            if next[nidx].kind == Material::Water as u8 {
                                next[nidx].energy = next[nidx].energy.saturating_add(30).min(255);
                                if next[nidx].energy > 200 {
                                    next[nidx] = Cell::new(Material::Steam as u8, other.variant, 180);
                                }
                            }
                        }
                        if other.kind == Material::Moonwater as u8 {
                            dampened = true;
                            if self.chance(FIRE_BOILS_MOONWATER) {
                                next[nidx] = Cell::new(Material::Steam as u8, other.variant, 180);
                            }
                        }
                        if heat_softens_cell(next, nidx, other, 42) {
                            if other.flags & FLAG_WET != 0 {
                                self.emit_vapor_from(nidx, old, next, Material::Steam as u8, other.variant, 150);
                            }
                            continue;
                        }
                        if other.kind == Material::Sand as u8 && cell.energy > 190 && self.chance(FIRE_GLASSES_SAND) {
                            next[nidx] = Cell::new(Material::Glass as u8, other.variant, 0);
                            continue;
                        }
                        if is_flammable(other.kind) && self.chance(burn_chance(other.kind)) {
                            next[nidx] = ignited_cell(other, 220);
                        }
                    }
                    if dampened {
                        next[idx].energy = next[idx].energy.saturating_sub(32);
                        if next[idx].energy < 18 && cell.age > 8 {
                            next[idx] = Cell::new(Material::Steam as u8, cell.variant, 130);
                        }
                    }
                }
                x if x == Material::Lava as u8 && !is_airborne(cell) => {
                    let mut cooling = 0;
                    let hot_neighbors = neighbors.iter().filter(|&&nidx| is_hot(old[nidx])).count();
                    for nidx in neighbors {
                        let other = old[nidx];
                        if other.kind == Material::Water as u8 || other.kind == Material::Moonwater as u8 {
                            cooling += if other.kind == Material::Moonwater as u8 { 50 } else { 72 };
                            if other.kind == Material::Water as u8 || self.chance(LAVA_BOILS_MOONWATER) {
                                next[nidx] = Cell::new(Material::Steam as u8, other.variant, 220);
                            }
                        }
                        if heat_softens_cell(next, nidx, other, 72) {
                            if other.flags & FLAG_WET != 0 {
                                self.emit_vapor_from(nidx, old, next, Material::Steam as u8, other.variant, 180);
                            }
                            continue;
                        }
                        if other.kind == Material::Sand as u8 && self.chance(LAVA_GLASSES_SAND) {
                            next[nidx] = Cell::new(Material::Glass as u8, other.variant, 0);
                            continue;
                        }
                        // Or a meteor's dust gets down the hole its splash opens and greens the bed of the pool, and
                        // the moss runs out under the garden and burns it (`docs/decisions/0046-lava-melts-stardust.md`).
                        if other.kind == Material::Stardust as u8
                            && next[nidx].kind == Material::Stardust as u8
                            && self.chance(LAVA_MELTS_STARDUST)
                        {
                            next[nidx] = Cell::empty();
                            continue;
                        }
                        if is_flammable(other.kind) && self.chance(LAVA_IGNITES) {
                            next[nidx] = ignited_cell(other, 240);
                        }
                    }
                    if cooling > 0 && next[idx].kind == Material::Lava as u8 {
                        next[idx].energy = next[idx].energy.saturating_sub(cooling);
                        if next[idx].energy < 90 && self.chance(QUENCHED_LAVA_SETS) {
                            next[idx] = Cell::new(Material::Stone as u8, cell.variant, 0);
                        }
                    } else if next[idx].kind == Material::Lava as u8
                        && self.chance(if hot_neighbors < 3 { LAVA_EDGE_COOLS } else { LAVA_DEEP_COOLS })
                    {
                        // Lava cools on its own, exposed edges fastest, so pools crust
                        // edge-inward and nothing stays molten forever without a heat source.
                        // Deep lava cooling too is what keeps a kept pool from lasting forever.
                        next[idx].energy = next[idx].energy.saturating_sub(4);
                        if next[idx].energy < 60 && self.chance(COOLED_LAVA_SETS) {
                            next[idx] = Cell::new(Material::Stone as u8, cell.variant, 0);
                        }
                    }
                }
                x if x == Material::Stardust as u8 => {
                    for nidx in neighbors {
                        let other = old[nidx];
                        if (other.kind == Material::Seed as u8
                            || other.kind == Material::Moss as u8
                            || other.kind == Material::Flower as u8)
                            && self.chance(STARDUST_CHARGES_LIFE)
                        {
                            next[nidx].energy = next[nidx].energy.saturating_add(24).min(255);
                            next[nidx].flags |= FLAG_COSMIC;
                        }
                        if other.kind == Material::Water as u8 && !is_airborne(other) {
                            let grain = if next[idx].kind == cell.kind { next[idx].energy } else { 0 };
                            let ink = self.ink_for(nidx as u32 % self.width, other.variant, grain);
                            next[nidx] = Cell::new(Material::Moonwater as u8, other.variant, MOONWATER_CHARGED + ink);
                            next[nidx].flags = FLAG_COSMIC | FLAG_INK | other.flags & FLAG_SPRING_WATER;
                            next[idx].energy -= ink;
                        }
                        if (other.kind == Material::Soil as u8 || other.kind == Material::Fungus as u8)
                            && self.chance(STARDUST_CHARGES_SOIL)
                        {
                            next[nidx].energy = next[nidx].energy.saturating_add(18).min(255);
                            next[nidx].flags |= FLAG_COSMIC;
                        }
                        if other.kind == Material::Fire as u8 && self.chance(STARDUST_SPARKLES_FIRE) {
                            next[nidx] = Cell::new(Material::Stardust as u8, other.variant, 140);
                            next[nidx].flags = FLAG_COSMIC;
                        }
                        if (other.kind == Material::Stone as u8 || other.kind == Material::Wall as u8)
                            && self.chance(STARDUST_ETCHES_STONE)
                        {
                            next[nidx].flags |= FLAG_COSMIC;
                            next[nidx].energy = next[nidx].energy.max(36);
                        }
                        // Stardust settling on a slick leaves a rainbow sheen that burns like a
                        // firework (see the oil arm). Oil is painted at energy 0, and a cell at 0
                        // loses its cosmic flag in `age_and_decay`, so the sheen lifts it as the
                        // etch above does; oil drains nothing, so the sheen stays.
                        if other.kind == Material::Oil as u8 && self.chance(STARDUST_SHEENS_OIL) {
                            next[nidx].flags |= FLAG_COSMIC;
                            next[nidx].energy = next[nidx].energy.max(36);
                        }
                    }
                }
                x if x == Material::Water as u8 || x == Material::Moonwater as u8 => {
                    let is_moonwater = cell.kind == Material::Moonwater as u8;
                    let vigor = if is_moonwater { 96 } else { 56 };
                    // Erosion needs FLOW, and this is the cheapest honest proxy the reaction
                    // pass has for it: water with somewhere to go. A stream falling over a lip
                    // always has open air around it; the still middle of a pond has none.
                    //
                    // Without it the rule eats the player's build: a stone bowl of standing water
                    // dissolves into a sand pit. With it, only the waterline wears, which is what a
                    // shoreline does. A wall basin is untouched either way; wall never erodes, and
                    // that is what makes Wall the material to build something permanent from.
                    let water_can_move = neighbors.iter().any(|&nidx| old[nidx].is_empty());
                    // Stricter than `water_can_move`: somewhere this water could actually MOVE.
                    // Rinsing soot and washing char claim RUNNING water, and open air above a still
                    // pond's surface is not running: a shallow open pond would rinse a sunken stone
                    // on tick 1 with no water moving.
                    let (cx, cy) = self.xy(idx);
                    let water_can_flow = self.liquid_can_flow(cx, cy, old);
                    if !is_moonwater && cell.energy > 150 && self.chance(HOT_WATER_STEAMS) {
                        // Simmering water vents a wisp and loses heat to evaporation.
                        self.emit_vapor_from(idx, old, next, Material::Steam as u8, cell.variant, 120);
                        next[idx].energy = next[idx].energy.saturating_sub(40);
                    }
                    for nidx in neighbors {
                        let other = old[nidx];
                        // Water warmer than ice gives the ice its heat (`ICE_TEMP`); the ice
                        // melts once it has taken enough, in its own arm.
                        if !is_moonwater && other.kind == Material::Ice as u8 && cell.energy > ICE_TEMP {
                            let given = (cell.energy - ICE_TEMP) / MELT_SHARE;
                            if next[nidx].kind == Material::Ice as u8 {
                                next[nidx].energy = next[nidx].energy.saturating_add(given).min(255);
                            }
                            next[idx].energy = next[idx].energy.saturating_sub(given);
                            continue;
                        }
                        if is_moonwater && other.kind == Material::Oil as u8 && self.chance(MOONWATER_STARS_OIL) {
                            next[nidx] = Cell::new(Material::Stardust as u8, other.variant, 150);
                            continue;
                        }
                        if !is_moonwater && other.kind == Material::Lava as u8 && !is_airborne(other) {
                            next[idx] = Cell::new(Material::Steam as u8, cell.variant, 220);
                            next[nidx].energy = next[nidx].energy.saturating_sub(72);
                            next[nidx].flags |= FLAG_SCORCHED;
                            if next[nidx].energy < 120 {
                                next[nidx] = Cell::new(Material::Stone as u8, other.variant, 0);
                                next[nidx].flags = FLAG_SCORCHED;
                            }
                            continue;
                        }
                        if !is_moonwater && other.kind == Material::Meteor as u8 {
                            // One wisp of steam to a rock, and none out of water in the air.
                            if is_airborne(cell) || next[nidx].kind != Material::Meteor as u8 {
                                continue;
                            }
                            // Only the first of a shower hisses, or two dozen puffs hide the splash.
                            let (rock_x, rock_y) = self.xy(nidx);
                            if !self.is_splashing(rock_x, y) {
                                if rock_y < y {
                                    self.strike_pond(rock_x, y, false, next);
                                }
                                next[idx] = Cell::new(Material::Steam as u8, cell.variant, 230);
                            }
                            next[nidx] = Cell::new(Material::Stone as u8, other.variant, 0);
                            next[nidx].flags = FLAG_SCORCHED;
                            continue;
                        }
                        if other.kind == Material::Ember as u8
                            && other.energy < COLD_CHAR_ENERGY
                            && water_can_flow
                            && self.chance(CHAR_WASHES)
                        {
                            // Charcoal wash: RUNNING water crumbles cold char away. Any touching
                            // water would dissolve a hearth doused under a still pond within ticks,
                            // contradicting the slow world, which spares char under water because a
                            // quenched hearth is a look somebody chose. Same flow test as the
                            // rinse; the roll comes after it.
                            next[nidx] = Cell::empty();
                            continue;
                        }
                        if !is_moonwater
                            && is_hydratable(other.kind)
                            && self.neighbor_has_kind(old, nidx, Material::Oil as u8)
                        {
                            // No wet-flag strip here: the oil arm already strips it from everything
                            // it touches, every tick.
                            next[nidx].energy = next[nidx].energy.saturating_sub(16);
                            continue;
                        }
                        if other.kind == Material::Seed as u8 {
                            let seed_vigor = if is_moonwater { 130 } else { 90 };
                            let energy = next[nidx].energy.saturating_add(seed_vigor).min(255);
                            next[nidx].energy = energy;
                            next[nidx].flags = (next[nidx].flags | FLAG_WET) & !FLAG_SCORCHED;
                            if is_moonwater {
                                next[nidx].flags |= FLAG_COSMIC;
                            }
                        }
                        if other.kind == Material::Moss as u8
                            || other.kind == Material::Fungus as u8
                            || other.kind == Material::Flower as u8
                        {
                            let nidx = self.drinks_for(nidx, old, next);
                            next[nidx].energy = next[nidx].energy.saturating_add(vigor / 2).min(255);
                            next[nidx].flags = (next[nidx].flags | FLAG_WET) & !FLAG_SCORCHED;
                            if is_moonwater {
                                next[nidx].flags |= FLAG_COSMIC;
                            }
                        }
                        if other.kind == Material::Soil as u8 {
                            if other.energy == 0 && other.age > 40 {
                                // Petrichor: the first water on long-dry soil breathes out a moist
                                // wisp. It vents from any open face, not straight up. Venting
                                // upward only meant the mist could never appear when a player
                                // waters from above — the water is sitting on the vent — which is
                                // to say, in the one gesture anybody actually makes.
                                if let Some(vent) = self.open_face(nidx, 0, old, next) {
                                    next[vent] = Cell::new(Material::Steam as u8, other.variant, 90);
                                }
                            }
                            next[nidx].energy = next[nidx].energy.saturating_add(vigor * 2).min(255);
                            next[nidx].flags = (next[nidx].flags | FLAG_WET) & !FLAG_SCORCHED;
                            if is_moonwater {
                                next[nidx].flags |= FLAG_COSMIC;
                            }
                        }
                        if other.kind == Material::Sand as u8 {
                            next[nidx].energy = next[nidx].energy.saturating_add(vigor).min(255);
                            next[nidx].flags |= FLAG_WET;
                        }
                        if other.kind == Material::Wood as u8 {
                            next[nidx].energy = next[nidx].energy.saturating_add(vigor).min(255);
                            next[nidx].flags |= FLAG_WET;
                            if is_moonwater {
                                next[nidx].flags &= !FLAG_SCORCHED;
                                next[nidx].flags |= FLAG_COSMIC;
                            }
                        }
                        if other.kind == Material::Stone as u8 {
                            next[nidx].energy = next[nidx].energy.saturating_add(vigor / 2).min(255);
                            next[nidx].flags |= FLAG_WET;
                            if is_moonwater {
                                next[nidx].flags |= FLAG_COSMIC;
                            }
                            // Soot is rinsed off by RUNNING water — water that could actually move
                            // (`liquid_can_flow`), not merely water with air above it. Otherwise a
                            // meteor shocked into scorched stone sinks into a still pond and loses
                            // its scorch within a tick or two, so the shock is never seen. The roll
                            // comes after the flow test, so still water takes no roll at all.
                            if next[nidx].flags & FLAG_SCORCHED != 0 && water_can_flow && self.chance(SOOT_RINSES) {
                                next[nidx].flags &= !FLAG_SCORCHED;
                            }
                            // `next[idx].kind == cell.kind` is an OWNERSHIP check, not a
                            // formality. Erosion consumes this water cell, and an earlier
                            // neighbour in the same loop may already have consumed it —
                            // quenching lava writes steam into it and then `continue`s, and
                            // meteor shock does the same. Without this guard erosion
                            // overwrites that steam with sand, so one water cell quenches
                            // the lava and then throws the result away.
                            if next[nidx].kind == Material::Stone as u8
                                && next[idx].kind == cell.kind
                                && next[nidx].energy >= 250
                                && water_can_move
                                && self.chance(SOAKED_STONE_ERODES)
                            {
                                // Erosion: fully saturated stone wears into a wet grain, and the
                                // water TAKES it — the grain drops into the cell the water was in
                                // and the water advances into the rock. Rolls happen per touching
                                // water cell, so heavier flow wears faster; sealed wall never
                                // erodes, which is what keeps Wall the material to build a
                                // permanent basin from.
                                //
                                // Leaving the grain where the stone was makes the rule
                                // self-terminating: the new sand forms a one-cell skin over the
                                // rock, the water never touches stone again, the stone dries back
                                // below saturation and erosion is over for good. A stream that
                                // cannot deepen its own channel is a stain, not erosion.
                                next[nidx] = Cell::new(cell.kind, cell.variant, cell.energy);
                                next[nidx].flags = cell.flags & !FLAG_INK;
                                next[idx] = Cell::new(Material::Sand as u8, other.variant, 60);
                                // Moonwater marks what it touches, and a grain it wore off a
                                // rock is something it touched: dropping the mark here made
                                // `moonwater.marks` quietly untrue for this one outcome. Keyed
                                // on `is_moonwater` like every other branch in this arm, NOT on
                                // the liquid's own flags — moonwater is cosmic by KIND and
                                // carries no cosmic flag of its own, so copying its flags across
                                // set nothing at all and the grain came out plain wet.
                                next[idx].flags = FLAG_WET | if is_moonwater { FLAG_COSMIC } else { 0 };
                                break;
                            }
                        }
                        if other.kind == Material::Wall as u8 {
                            let wall_vigor = (vigor / if is_moonwater { 3 } else { 5 }).max(8);
                            next[nidx].energy = next[nidx].energy.saturating_add(wall_vigor).min(255);
                            next[nidx].flags |= FLAG_WET;
                            if is_moonwater {
                                next[nidx].flags |= FLAG_COSMIC;
                            }
                            if next[nidx].flags & FLAG_SCORCHED != 0 && water_can_flow && self.chance(SOOT_RINSES) {
                                next[nidx].flags &= !FLAG_SCORCHED;
                            }
                        }
                    }
                }
                x if x == Material::Ice as u8 => {
                    // Not a falling rock: it is past before the ice can melt, and breaks what it lands on.
                    // Melting the sides of the dent as it goes by leaves water that quenches the next rock
                    // of its shower, and only the first or two of five ever strike.
                    if neighbors.iter().any(|&nidx| is_hot(old[nidx]) && old[nidx].kind != Material::Meteor as u8) {
                        next[idx] = Cell::new(Material::Water as u8, cell.variant, 70);
                        next[idx].flags = cell.flags & FLAG_SPRING_WATER;
                        continue;
                    }
                    // Ice's energy is its warmth, given it by warmer water. Enough, and it
                    // melts (`ICE_MELT`); a little, and it re-chills a point a tick.
                    if cell.energy >= ICE_MELT {
                        next[idx] = Cell::new(Material::Water as u8, cell.variant, 60);
                        next[idx].flags = cell.flags & FLAG_SPRING_WATER;
                        continue;
                    }
                    if cell.energy > ICE_COLD {
                        next[idx].energy = next[idx].energy.saturating_sub(1);
                    }
                    // A splinter is too small and too quick to freeze what it passes.
                    if cell.flags & FLAG_SPLINTER != 0 {
                        continue;
                    }
                    if cell.flags & FLAG_CRACKED != 0 && cell.age >= CRACK_HEALS {
                        next[idx].flags &= !FLAG_CRACKED;
                    }
                    for nidx in neighbors {
                        let other = old[nidx];
                        if other.kind == Material::Water as u8 && other.energy <= ICE_TEMP && self.chance(ICE_FREEZES_WATER) {
                            next[nidx] = Cell::new(Material::Ice as u8, other.variant, 90);
                            next[nidx].flags = other.flags & FLAG_SPRING_WATER;
                        } else if other.kind == Material::Moonwater as u8 && self.chance(ICE_FREEZES_MOONWATER) {
                            next[nidx] = Cell::new(Material::Ice as u8, other.variant, 110);
                            next[nidx].flags = FLAG_COSMIC | other.flags & FLAG_SPRING_WATER;
                        } else if other.kind == Material::Steam as u8 {
                            // A puff never frosts: it would make ice, and bring heat, out of
                            // vapour that was never water.
                            if other.flags & FLAG_PUFF != 0 || !self.chance(ICE_FROSTS_STEAM) {
                                continue;
                            }
                            // Frost from steam brings the steam's heat into the ice, all of it
                            // above ICE_TEMP: a wisp frosts it, a flood of quench steam beside lava
                            // melts it. Frost that brought no heat would grow an ice block beside
                            // poured lava. Keeping hot steam from freezing at all is not the fix:
                            // it takes the frost out of `ice.condenses` and `steam.frosts`. Only
                            // the first ice to catch a cell takes its heat, so none is doubled.
                            if next[nidx].kind == Material::Steam as u8 {
                                next[idx].energy = next[idx].energy.saturating_add(other.energy.saturating_sub(ICE_TEMP)).min(255);
                            }
                            next[nidx] = Cell::new(Material::Ice as u8, other.variant, 70);
                        } else if other.kind == Material::Stone as u8 || other.kind == Material::Wall as u8 {
                            // Frost gets into masonry only through the water it holds, so a dry
                            // rock beside ice stays bare and a wet one frosts. Dry masonry must not
                            // fall through to the generic freeze below: the 72 energy it writes
                            // reads as dampness the next tick, and dry and damp would end
                            // identically frosted.
                            if other.flags & FLAG_WET != 0 || other.energy > 40 {
                                next[nidx].flags = (next[nidx].flags | FLAG_FROZEN) & !FLAG_SCORCHED;
                                next[nidx].energy = next[nidx].energy.max(88);
                            }
                        } else if is_freezable(other.kind) && self.chance(ICE_FROSTS_FREEZABLE) {
                            next[nidx].flags |= FLAG_FROZEN;
                            next[nidx].energy = next[nidx].energy.max(72);
                        }
                    }
                }
                x if x == Material::Steam as u8 => {
                    let ice_nearby = neighbors.iter().any(|&nidx| old[nidx].kind == Material::Ice as u8);
                    // A puff is vapour a wisp spread into, never water: one water cell's wisp puffs
                    // into a dozen, so it neither turns back into water or ice nor wets what it
                    // touches (heat vents a wet wall as ordinary steam, which condenses, so a
                    // wetting puff would make water). It skips those rolls. And a puff that meets
                    // ice is gone, so it never crowds the ice's face: puffs lingering there keep
                    // wisps from reaching it.
                    let puff = cell.flags & FLAG_PUFF != 0;
                    if puff {
                        if ice_nearby && next[idx].kind == Material::Steam as u8 {
                            next[idx] = Cell::empty();
                        }
                        continue;
                    }
                    if ice_nearby && self.chance(STEAM_FREEZES_BY_ICE) {
                        next[idx] = Cell::new(Material::Ice as u8, cell.variant, 70);
                    }
                    let hot_nearby = neighbors.iter().any(|&nidx| is_hot(old[nidx]));
                    if !ice_nearby && !hot_nearby {
                        for nidx in neighbors {
                            let other = old[nidx];
                            if other.kind == Material::Stone as u8 || other.kind == Material::Wall as u8 {
                                let condensation = if other.kind == Material::Stone as u8 { 58 } else { 26 };
                                next[nidx].energy = next[nidx].energy.saturating_add(condensation).min(255);
                                // Condensation wets a surface; it does not wash soot off it — that
                                // is running water's job (the rinse, gated on flow). Moving water
                                // throws mist that condenses on every stone near a pond, so
                                // condensation that cleared scorch would wipe a meteor's shock off
                                // scorched stone before anyone saw it.
                                next[nidx].flags |= FLAG_WET;
                                if other.kind == Material::Stone as u8 && self.chance(STEAM_CONDENSES_ON_STONE) {
                                    next[idx] = Cell::new(Material::Water as u8, cell.variant, 50);
                                }
                            } else if other.kind == Material::Glass as u8 {
                                // Glass dew: steam fogs the pane and beads back into water,
                                // so a sealed glass terrarium keeps its moisture cycling.
                                next[nidx].energy = next[nidx].energy.saturating_add(46).min(255);
                                next[nidx].flags |= FLAG_WET;
                                if self.chance(STEAM_CONDENSES_ON_GLASS) {
                                    next[idx] = Cell::new(Material::Water as u8, cell.variant, 50);
                                }
                            }
                        }
                    }
                }
                x if x == Material::Smoke as u8 => {
                    for nidx in neighbors {
                        let other = old[nidx];
                        if is_sootable(other.kind)
                            && other.flags & (FLAG_WET | FLAG_FROZEN) == 0
                            && (cell.energy > 70 || cell.age > 16)
                        {
                            next[nidx].flags |= FLAG_SCORCHED;
                        }
                    }
                }
                x if x == Material::Ember as u8 => {
                    // Heat relights spent ember below 60, and a crack anywhere in the band it
                    // holds: a crack kept at 66-90 must catch again beside a new flame, or a
                    // smouldering log would stop carrying a second fire through it. `x` is the kind
                    // in this arm, so the crack is read from `idx`.
                    let relights = cell.energy < 60
                        || (cell.energy <= 90 && ember_crack(idx as u32 % self.width, idx as u32 / self.width));
                    for nidx in neighbors {
                        let other = old[nidx];
                        if other.kind == Material::Water as u8 || other.kind == Material::Moonwater as u8 {
                            next[idx].energy = next[idx].energy.saturating_sub(120);
                            next[idx].flags |= FLAG_WET;
                            // A hot ember hisses on 1 roll in 2 (1 in 6 before steam billowed).
                            // The bed gets this roll only on the tick water first reaches it, so
                            // at 1 in 6 a doused burning log billowed into a cloud half the size:
                            // about 60 cells at its biggest against 120, over 16 seeds.
                            if cell.energy > 40 && self.chance(DOUSED_EMBER_STEAMS) {
                                next[nidx] = Cell::new(Material::Steam as u8, other.variant, 170);
                            }
                            continue;
                        }
                        if relights && is_hot(other) && next[idx].kind == Material::Ember as u8 {
                            next[idx].energy = 210;
                            next[idx].flags &= !FLAG_WET;
                            continue;
                        }
                        if cell.energy > 90
                            && is_flammable(other.kind)
                            && self.chance(burn_chance(other.kind) * 3 / 2)
                        {
                            // Dries before ignition, as a flame does: the roll that would light a
                            // wet neighbour dries and scorches it instead, with the flame's drying
                            // heat. A burning log is mostly ember, so without this a soaked log
                            // lights straight through and never shows `fire.dries`. It spends the
                            // same roll, so a scene with no wet fuel beside an ember plays out
                            // exactly as it would without it. A frozen cell is left to the existing
                            // rules.
                            if is_scorchable(other.kind)
                                && other.flags & FLAG_WET != 0
                                && other.flags & FLAG_FROZEN == 0
                            {
                                next[nidx].flags = (next[nidx].flags & !FLAG_WET) | FLAG_SCORCHED;
                                next[nidx].energy = next[nidx].energy.saturating_sub(42);
                                continue;
                            }
                            next[nidx] = ignited_cell(other, 210);
                        }
                    }
                    if cell.energy > 90 && self.chance(EMBER_SMOKES) {
                        self.emit_vapor_from(idx, old, next, Material::Smoke as u8, cell.variant, 80);
                    }
                }
                x if x == Material::Oil as u8 => {
                    // Heat, or a spark: a firework raining onto a slick, or a meteor's tail
                    // brushing it, sets it alight. Sparks are kept out of `is_hot` itself, which
                    // would let every spark light wood and melt ice.
                    if neighbors
                        .iter()
                        .any(|&nidx| is_hot(old[nidx]) || old[nidx].kind == Material::Spark as u8)
                    {
                        next[idx] = Cell::new(Material::Fire as u8, cell.variant, 240);
                        if cell.flags & FLAG_COSMIC != 0 {
                            // A slick stardust has given a sheen burns like a firework: its flame
                            // keeps the cosmic flag (the renderer's coloured fire) and each cell
                            // throws one spark upward, which can light powder and oil in its path.
                            next[idx].flags = FLAG_COSMIC;
                            let dir = SHEEN_SPARK_DIRS[(self.rand() % 3) as usize];
                            let (dx, dy) = SPARK_DIRS[dir];
                            // `x` in this arm is the matched kind, not the column.
                            let (cx, cy) = self.xy(idx);
                            let (sx, sy) = (cx + dx, cy + dy);
                            if self.in_bounds(sx, sy) {
                                let sidx = self.idx(sx as u32, sy as u32);
                                if old[sidx].is_empty() && next[sidx].is_empty() {
                                    next[sidx] = Cell::new(Material::Spark as u8, dir as u8, 235);
                                }
                            }
                        }
                        continue;
                    }
                    // A sheen spreads through its slick, so stardust settling on the top film
                    // colours the pool: an unsheened cell beside a sheened one takes it now and then.
                    if cell.flags & FLAG_COSMIC == 0
                        && neighbors.iter().any(|&nidx| {
                            old[nidx].kind == Material::Oil as u8 && old[nidx].flags & FLAG_COSMIC != 0
                        })
                        && self.chance(SHEEN_SPREAD)
                    {
                        next[idx].flags |= FLAG_COSMIC;
                        next[idx].energy = next[idx].energy.max(36);
                    }
                    for nidx in neighbors {
                        let other = old[nidx];
                        if is_hydratable(other.kind) {
                            next[nidx].energy = next[nidx].energy.saturating_sub(28);
                            next[nidx].flags &= !FLAG_WET;
                        }
                    }
                }
                _ => {}
            }
        }
    }

    fn neighbor_indices(&self, x: i32, y: i32) -> Vec<usize> {
        let mut indices = Vec::with_capacity(8);
        for dy in -1..=1 {
            for dx in -1..=1 {
                if dx == 0 && dy == 0 {
                    continue;
                }
                let nx = x + dx;
                let ny = y + dy;
                if self.in_bounds(nx, ny) {
                    indices.push(self.idx(nx as u32, ny as u32));
                }
            }
        }
        indices
    }

    /// Re-teaching a wellspring, for an attuned cell that is not already holding a lesson.
    /// Returns true when it learned or took one up this tick.
    ///
    /// Chilled, it drinks the first touching source that is NOT what it already pours: a spring
    /// sits in its own pool or pile, and drinking that back would undo a lesson a tick after it was
    /// offered.
    ///
    /// Chilled or not, it also takes up a different lesson that a taught neighbour holds, so
    /// the whole spring learns, not just the few cells the new material landed on. The
    /// dormant core never attuned and never reaches here, so it stays dark.
    fn learn_or_adopt(
        &self,
        idx: usize,
        remembered: u16,
        chilled: bool,
        neighbors: &[usize],
        old: &[Cell],
        next: &mut [Cell],
    ) -> bool {
        if next[idx].kind != Material::Wellspring as u8 {
            return false;
        }
        // Drinking is only for a cell with no lesson beside it. Without this, a cell the lesson had
        // reached and let go of could be chilled again by its own pool freezing outward, and the
        // old pool water is then a "new" material to it: with sand dropped a quarter-second after
        // the ice, one cell flips back and forth between water and sand, and the spring ends water.
        // Next to a held lesson a cell can only take that lesson up.
        let lesson_beside = neighbors.iter().any(|&nidx| {
            old[nidx].kind == Material::Wellspring as u8 && old[nidx].flags & FLAG_TAUGHT != 0
        });
        if chilled && !lesson_beside {
            for &nidx in neighbors {
                let other = old[nidx];
                if is_wellspring_source(other.kind) && other.kind as u16 != remembered {
                    next[idx].energy = other.kind as u16;
                    next[idx].flags |= FLAG_TAUGHT;
                    next[idx].age = 0;
                    if next[nidx].kind == other.kind {
                        next[nidx] = Cell::empty();
                    }
                    return true;
                }
            }
        }
        // Taking up a lesson relays it, even for a cell that already remembers that material:
        // otherwise a spring partly attuned to it already (sand from an earlier offering, say)
        // stopped the lesson at its first matching cell. Only a FRESH lesson is taken up — one
        // learned or taken up last tick, or held under ice right now (a chilled holder restarts its
        // age every tick). Ageing latches beside each other would otherwise re-teach one another
        // forever, and the latch would never clear once the ice was gone. A lesson that starts the
        // natural way spreads both ways and its fronts cancel where they meet: on a closed 676-cell
        // ring every latch clears within ~700 ticks of the ice going. Only a lesson staged by hand
        // (in a loaded scene) to run ONE way round a ring longer than LESSON_HOLD keeps circling,
        // and that spring still pours its lesson; it just cannot be taught again. This is recorded
        // rather than guarded.
        for &nidx in neighbors {
            let other = old[nidx];
            if other.kind == Material::Wellspring as u8
                && other.flags & FLAG_TAUGHT != 0
                && other.age <= 1
            {
                next[idx].energy = other.energy;
                next[idx].flags |= FLAG_TAUGHT;
                next[idx].age = 0;
                return true;
            }
        }
        false
    }

    fn neighbor_has_kind(&self, cells: &[Cell], idx: usize, kind: u8) -> bool {
        let (x, y) = self.xy(idx);
        self.neighbor_indices(x, y)
            .iter()
            .any(|&nidx| cells[nidx].kind == kind)
    }

    fn update_sand(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if cell.flags & FLAG_THROWN != 0 {
            self.fly_sand(idx, cell, old, next);
            return;
        }
        let wet = cell.flags & FLAG_WET != 0 || cell.energy > 35;
        if wet {
            self.update_powder(idx, cell, old, next, 2);
        } else {
            let (x, y) = self.xy(idx);
            // A dry grain drops two cells a tick through air, but settles through a liquid
            // like anything else — so the second cell is only taken after a real fall.
            let sinking = y + 1 < self.height as i32
                && is_free_liquid(next[self.idx(x as u32, (y + 1) as u32)].kind);
            if self.try_fall(idx, x, y + 1, cell, old, next) {
                if !sinking {
                    let dropped = self.idx(x as u32, (y + 1) as u32);
                    self.try_fall(dropped, x, y + 2, cell, old, next);
                }
            } else {
                for (dx, dy) in self.fall_dirs() {
                    if dx != 0 && self.try_fall(idx, x + dx, y + dy, cell, old, next) {
                        break;
                    }
                }
            }
        }
        if wet && next[idx].kind == Material::Sand as u8 && next[idx].energy > 0 {
            next[idx].flags |= FLAG_WET;
        } else if next[idx].kind == Material::Sand as u8 && next[idx].energy == 0 {
            next[idx].flags &= !FLAG_WET;
        }
    }

    fn update_powder(
        &mut self,
        idx: usize,
        cell: Cell,
        old: &[Cell],
        next: &mut [Cell],
        sluggishness: u32,
    ) {
        if sluggishness > 1 && self.tick_count % sluggishness != 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        let dirs = self.fall_dirs();
        for (dx, dy) in dirs {
            if self.try_fall(idx, x + dx, y + dy, cell, old, next) {
                return;
            }
        }
    }

    /// Unsupported stone drops straight down one cell per tick — no diagonal slip, so
    /// pillars, floors, and shelves hold and only true overhangs fall. Liquid is not
    /// support: stone settles through it like any other grain. Motion halts the instant
    /// anything solid (stone, wall, growth) sits directly below. Wall never moves.
    fn update_stone(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        let (x, y) = self.xy(idx);
        self.try_fall(idx, x, y + 1, cell, old, next);
    }

    fn update_soil(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        self.update_powder(idx, cell, old, next, 2);
        if next[idx].flags & FLAG_FROZEN != 0 {
            return;
        }
        // Soil that a rooted seed is standing on is spoken for. Without this a watered bed greens
        // over long before anything can germinate — the seed needs Soil directly beneath it, and
        // moss would win that race, so a watered garden would end as a moss carpet and never as a
        // flower.
        let (x, y) = self.xy(idx);
        let claimed = self.soil_is_claimed(x, y, old);
        // Moss is a carpet on GROUND, so only soil that has come to rest greens. Once soil
        // could sink, soaked grains greened on the way down and hung in the water as moss.
        let at_rest = y + 1 >= self.height as i32 || {
            let below = old[self.idx(x as u32, (y + 1) as u32)].kind;
            below != Material::Empty as u8 && !is_free_liquid(below)
        };
        if !claimed
            && at_rest
            && next[idx].kind == Material::Soil as u8
            && next[idx].energy > 140
            && cell.age > 10
            && self.chance(if next[idx].flags & FLAG_COSMIC != 0 { SOIL_GREENS_COSMIC } else { SOIL_GREENS })
        {
            next[idx] = Cell::new(Material::Moss as u8, cell.variant, 90);
            next[idx].flags = FLAG_WET;
        }
    }

    /// Ground a living seed is standing on, which moss may not take — neither by the
    /// soil greening on its own nor by moss spreading in from a neighbour. The claim is
    /// held only while the seed is still viable: a seed that dries out releases the
    /// ground, so the soil → moss → fungus → soil loop still closes on an abandoned bed.
    fn soil_is_claimed(&self, x: i32, y: i32, old: &[Cell]) -> bool {
        if y <= 0 {
            return false;
        }
        let above = old[self.idx(x as u32, (y - 1) as u32)];
        above.kind == Material::Seed as u8
            && above.flags & FLAG_ROOTED != 0
            && (above.flags & FLAG_WET != 0 || above.energy > 40)
    }

    fn update_liquid(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        // `throw_splash` moves what is in the air.
        if is_airborne(cell) || is_airborne(next[idx]) {
            return;
        }
        let (x, y) = self.xy(idx);
        let calm = self.is_calmed(x);
        let side = if self.tick_count % 2 == 0 { 1 } else { -1 };
        let mut landed = self.first_move(idx, [(0, 1), (side, 1), (-side, 1)], cell, old, next);
        if landed.is_none() {
            let fall = self.nearest_fall(x, y, side, old, next);
            landed = if fall == 0 {
                self.first_move(idx, [(side, 0), (-side, 0), (side * 2, 0), (-side * 2, 0)], cell, old, next)
            } else {
                // Only that way. Water that cannot get there yet waits: shuffling back instead carries
                // the row away from the edge again, and mists as it goes.
                self.first_move(idx, [(fall.clamp(-2, 2), 0), (fall.signum(), 0)], cell, old, next)
            };
        }
        // Moving water throws spray (MIST_ODDS). The roll comes after the move, so water that cannot
        // move — a settled pond — never draws on the RNG at all, unless a spring poured it and the springs
        // hold too much (`SPRINGS_HOLD`).
        let resting = landed.is_none();
        if resting && !(self.springs_full && next[idx].kind == cell.kind && next[idx].flags & FLAG_SPRING_WATER != 0) {
            return;
        }
        if !calm && self.chance(MIST_ODDS) {
            let at = landed.unwrap_or(idx);
            next[at] = if resting && y > 0 && !next[self.idx(x as u32, y as u32 - 1)].is_empty() {
                // Under the surface it only goes, and the water above closes over it. Mist there is a pale
                // speck deep in a still lake.
                Cell::empty()
            } else {
                // An odd variant: expiring steam condenses back into a droplet when `variant & 3 == 0`, and
                // mist that kept the water's variant would rain back forever, so a puddle would never quite
                // dry. Mist disperses; steam from heat still condenses.
                Cell::new(Material::Steam as u8, cell.variant | 1, MIST_ENERGY)
            };
        }
    }

    /// Makes the first of these moves that is free, and says where the cell landed.
    fn first_move<const N: usize>(&self, idx: usize, moves: [(i32, i32); N], cell: Cell, old: &[Cell], next: &mut [Cell]) -> Option<usize> {
        let (x, y) = self.xy(idx);
        let (dx, dy) = moves.into_iter().find(|&(dx, dy)| self.try_move(idx, x + dx, y + dy, cell, old, next, true))?;
        Some(self.idx((x + dx) as u32, (y + dy) as u32))
    }

    /// How many columns away water in this row could drop off it, less than 0 to the left, and 0 if nowhere
    /// near. It looks THROUGH the water beside it, so a whole row runs for the edge, half of it each way, and
    /// a heap slumps through its full depth. When only the end of each row runs, the heap drains one cell at
    /// a time down its face like sand, and is still 16 rows proud 5 s on however fast that cell goes.
    ///
    /// Water one deep on the ground looks for nothing. It lies as a puddle and dries, or every shelf and bed
    /// would shed its last film over the edge.
    fn nearest_fall(&self, x: i32, y: i32, side: i32, old: &[Cell], next: &[Cell]) -> i32 {
        let free = |cx: i32, cy: i32, cells: &[Cell]| self.in_bounds(cx, cy) && cells[self.idx(cx as u32, cy as u32)].is_empty();
        let wet = |cx: i32, cy: i32| self.in_bounds(cx, cy) && is_water_like(old[self.idx(cx as u32, cy as u32)].kind);
        // Most of a pond is hemmed in, and looks no further than this.
        if !wet(x, y + 1) || ![-2, -1, 1, 2].iter().any(|dx| free(x + dx, y, next)) {
            return 0;
        }
        let mut shut = [false; 2];
        for off in 1..=WATER_SEEKS {
            for (way, shut) in [side, -side].into_iter().zip(&mut shut) {
                let cx = x + way * off;
                if *shut {
                    continue;
                } else if free(cx, y, old) {
                    if free(cx, y + 1, old) {
                        return way * off;
                    }
                } else if !wet(cx, y) {
                    *shut = true;
                }
            }
        }
        0
    }

    /// Lava is thick. It falls like any liquid, but on the level only lava with more lava on top of
    /// it is pushed aside, one cell, by the weight above; lava at the surface creeps one roll in
    /// `LAVA_CREEPS`. So a pour heaps into a dome that slumps as it crusts, and runs down a slope
    /// as a tongue. Moving as water does, hopping two cells, a pour would level into a sheet one
    /// grain deep across the floor (`docs/decisions/0018-lava-is-thick.md`).
    ///
    /// Two ticks in four, one of each pass direction, as oil: on even ticks only it would always
    /// see the left-to-right pass, so its side would never flip and a pour would set off to one
    /// side.
    fn update_lava(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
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
        let side = if self.tick_count % 2 == 0 { 1 } else { -1 };
        for (dx, dy) in [(0, 1), (side, 1), (-side, 1)] {
            if self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                return;
            }
        }
        let pressed = y > 0 && old[self.idx(x as u32, (y - 1) as u32)].kind == Material::Lava as u8;
        // The roll is made only for surface lava that could not fall.
        if !pressed && !self.chance(LAVA_CREEPS) {
            return;
        }
        for dx in [side, -side] {
            if self.try_move(idx, x + dx, y, cell, old, next, true) {
                return;
            }
        }
    }

    fn update_oil(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        // Two ticks in four, one of each pass direction. Even ticks alone are always the
        // left-to-right pass, so the side would never flip and every slick would slide one way to
        // the board's edge. Moving against the pass also lets a whole run shift in one tick, so one
        // direction alone drifts either way; one tick of each is what makes a pour spread evenly.
        if self.tick_count % 4 >= 2 {
            return;
        }
        // Spring oil fades (`OIL_SPRING_FADES`). The roll is only made for a spring's oil, so
        // oil a player pours never draws on the RNG here.
        if next[idx].kind == Material::Oil as u8
            && next[idx].flags & FLAG_SPRING_OIL != 0
            && self.chance(OIL_SPRING_FADES)
        {
            next[idx] = Cell::empty();
            return;
        }
        let (x, y) = self.xy(idx);
        if y > 0 {
            let above = self.idx(x as u32, (y - 1) as u32);
            if is_water_like(old[above].kind)
                && next[above].kind == old[above].kind
                && next[idx].kind == Material::Oil as u8
            {
                let water = next[above];
                next[above] = next[idx];
                next[idx] = water;
                return;
            }
        }

        let below = if y + 1 < self.height as i32 {
            old[self.idx(x as u32, (y + 1) as u32)].kind
        } else {
            Material::Wall as u8
        };
        let supported = below != Material::Empty as u8 && below != Material::Smoke as u8 && below != Material::Steam as u8;
        // Oil keeps flowing the way it is going until it is blocked, then turns round. With the
        // side alternating instead, a poured heap shuffled left and right in place and never
        // spread. The way is `FLAG_DRIFT_EAST` (a gliding seed's) flipped by the variant's low
        // bit, so a painted dab, whose flags are all clear, starts out both ways.
        let east = (cell.flags & FLAG_DRIFT_EAST != 0) != (cell.variant & 1 != 0);
        let side = if east { 1 } else { -1 };
        let falling = [(0, 1), (side, 1), (-side, 1), (side, 0), (-side, 0), (side * 2, 0), (-side * 2, 0)];
        let sheeting = [(side, 0), (side * 2, 0), (0, 1), (side, 1), (-side, 1)];
        // Oil on oil sheets sideways; oil resting on anything else does not skate, though it
        // still runs down a slope. So a pour spreads into a sheet one cell deep and comes to
        // rest, where a film that kept shifting into every gap never settled.
        let on_oil = below == Material::Oil as u8;
        let dirs: &[(i32, i32)] = if !supported {
            &falling
        } else if on_oil {
            &sheeting
        } else {
            &sheeting[2..]
        };
        for &(dx, dy) in dirs {
            if self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                return;
            }
        }
        if on_oil && next[idx].kind == Material::Oil as u8 {
            next[idx].flags ^= FLAG_DRIFT_EAST;
        }
    }

    fn update_gas(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell], speed: u32) {
        if speed > 1 && self.tick_count % speed != 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        let side = if self.tick_count % 2 == 0 { 1 } else { -1 };
        let dirs = [(0, -1), (side, -1), (-side, -1), (side, 0), (-side, 0)];
        let mut at = idx;
        for (dx, dy) in dirs {
            if self.try_move(idx, x + dx, y + dy, cell, old, next, false) {
                at = self.idx((x + dx) as u32, (y + dy) as u32);
                break;
            }
        }
        if cell.kind == Material::Steam as u8 {
            self.billow(idx, at, cell, old, next);
        }
    }

    /// Hot steam billows: the first time a wisp has open air around it, it puffs into the open
    /// cells of `PUFF_SHAPE` around where it rose, and the puffs fade in about 3 s. Steam leaves
    /// every source one cell at a time and rises at once, so without this a kettle, a hot pond or a
    /// doused fire draws a dotted thread. The renderer already draws a body of steam as a soft
    /// cloud, and no shading can make one out of cells that are not there
    /// (`docs/decisions/0017-steam-billows.md`).
    ///
    /// It is a wisp's FIRST open air, not its first tick, because quench steam is born inside the
    /// water it boiled and reaches the air only after bubbling up. Mist never billows, and a puff
    /// never does, so one wisp puffs once. Puffs only fill empty cells that touch the wisp or a
    /// puff placed before them, so none appears through a wall: checking emptiness alone would let
    /// a wisp sealed inside a one-cell wall puff out beyond it. They never turn back into water or
    /// ice and wet nothing (the steam and ice arms), and vanish when spent (`age_and_decay`), so
    /// they cost no water and carry no heat anywhere. No RNG.
    fn billow(&self, idx: usize, at: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if cell.energy <= MIST_ENERGY || cell.flags & (FLAG_PUFF | FLAG_BILLOWED) != 0 {
            return;
        }
        // Only the wisp itself puffs. Water sinking through it this tick trades places with it
        // (a bubble), and then it puffs from where it is next tick; puffing from the cell it
        // left, unmarked, sprayed lines of puffs along a hot pond's surface every tick.
        if next[at].kind != Material::Steam as u8 || next[at].flags & FLAG_PUFF != 0 {
            return;
        }
        let (px, py) = self.xy(at);
        let mut placed = [at; PUFF_SHAPE.len() + 1];
        let mut count = 1;
        for (ox, oy) in PUFF_SHAPE {
            let (tx, ty) = (px + ox, py + oy);
            if !self.in_bounds(tx, ty) {
                continue;
            }
            let target = self.idx(tx as u32, ty as u32);
            let joined = [(1, 0), (-1, 0), (0, 1), (0, -1)].iter().any(|&(dx, dy)| {
                self.in_bounds(tx + dx, ty + dy) && placed[..count].contains(&self.idx((tx + dx) as u32, (ty + dy) as u32))
            });
            if joined && next[target].is_empty() && (old[target].is_empty() || target == idx) {
                let mut puff = Cell::new(Material::Steam as u8, cell.variant | 1, PUFF_ENERGY);
                puff.age = next[at].age;
                puff.flags = FLAG_PUFF;
                next[target] = puff;
                placed[count] = target;
                count += 1;
            }
        }
        if count > 1 {
            next[at].flags |= FLAG_BILLOWED;
        }
    }

    fn update_fire(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Fire as u8 {
            return;
        }
        let (x, y) = self.xy(idx);
        if self.chance(FIRE_SMOKES) && y > 0 {
            let target = self.idx(x as u32, (y - 1) as u32);
            if old[target].is_empty() && next[target].is_empty() {
                next[target] = Cell::new(Material::Smoke as u8, cell.variant, 80);
            }
        }
        if self.chance(FIRE_BURNS_OUT) {
            next[idx] = Cell::new(Material::Smoke as u8, cell.variant, 70);
        }
    }

    fn update_seed(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        // A frozen seed stops gliding and falls like any other until it thaws.
        if cell.flags & FLAG_WINDBORNE != 0 && next[idx].flags & FLAG_FROZEN == 0 {
            if cell.flags & FLAG_FLUNG != 0 {
                self.fling_seed(idx, cell, old, next);
            } else {
                self.glide_seed(idx, cell, old, next);
            }
            return;
        }
        let (x, y) = self.xy(idx);
        if y + 1 < self.height as i32 {
            let below = old[self.idx(x as u32, (y + 1) as u32)];
            // A seed over open air or a liquid is still falling, and does nothing else until
            // it lands — which is how a seed dropped into a pond reaches the bed to root.
            if below.is_empty() || is_free_liquid(below.kind) {
                self.update_powder(idx, cell, old, next, 1);
                return;
            }
            if next[idx].flags & FLAG_FROZEN != 0 {
                return;
            }
            let neighbors = self.neighbor_indices(x, y);
            let wet = cell.flags & FLAG_WET != 0 || cell.energy > 70;
            let cosmic = cell.flags & FLAG_COSMIC != 0
                || neighbors.iter().any(|&nidx| {
                    old[nidx].kind == Material::Moonwater as u8
                        || old[nidx].kind == Material::Stardust as u8
                });
            if wet
                && cell.energy > 80
                && neighbors
                    .iter()
                    .any(|&nidx| old[nidx].kind == Material::Fungus as u8)
                && self.chance(SEED_ROTS_BY_FUNGUS)
            {
                next[idx] = Cell::new(Material::Fungus as u8, cell.variant, 90);
                next[idx].flags = FLAG_WET;
                return;
            }
            // Water soaks down through a seed bed. Without this a painted bed never germinates at
            // all: the seeds touching soil are buried at the bottom and never meet the water, while
            // the seeds the water does reach are sitting on other seeds.
            if y > 0 {
                let above = old[self.idx(x as u32, (y - 1) as u32)];
                if above.kind == Material::Seed as u8 && above.energy > SEED_SOAK_LOSS {
                    let soaked = above.energy - SEED_SOAK_LOSS;
                    if soaked > next[idx].energy {
                        next[idx].energy = soaked;
                    }
                }
            }
            // A wet seed is grounded by soil directly under it, by the moss carpet that soil
            // greens into, or by another grounded seed, so a bed is rooted as a whole and
            // sprouts from its surface. Moss counts because a garden's soil is moss by the
            // time it blooms, and the seeds its flowers set land there.
            let grounded = below.kind == Material::Soil as u8
                || below.kind == Material::Moss as u8
                || (below.kind == Material::Seed as u8 && below.flags & FLAG_ROOTED != 0);
            if grounded && wet {
                next[idx].flags |= FLAG_ROOTED;
                // Germination: a fed, rooted seed becomes the base of a growing stalk.
                // Its energy is the stalk's height budget, varied per seed by variant.
                // Only a seed with open sky above sprouts — a buried one would germinate
                // into a stalk that can never climb, wasting the bed's whole surface.
                let open_above = y > 0 && is_growable(old[self.idx(x as u32, (y - 1) as u32)].kind);
                if open_above
                    && cell.age > 30
                    && cell.energy > 70
                    && !self.plant_nearby(x, y, old, next)
                    && self.chance(if cosmic { SEED_SPROUTS_COSMIC } else { SEED_SPROUTS })
                {
                    next[idx] = Cell::new(
                        Material::Stem as u8,
                        cell.variant,
                        // Each segment costs 55, so this is a 7-to-10 cell stalk: any shorter, and
                        // a watered bed reads as a lawn with heads on it
                        // (`docs/decisions/0025-garden-pacing.md`).
                        STEM_BUDGET + u16::from(cell.variant & 3) * 55 + if cosmic { 55 } else { 0 },
                    );
                    next[idx].flags = FLAG_ROOTED | if cosmic { FLAG_COSMIC } else { 0 };
                    return;
                }
            }
            if below.kind == Material::Moss as u8 && wet && cell.energy > 110 && self.chance(MOSS_SMOTHERS_SEED) {
                next[idx] = Cell::new(Material::Moss as u8, cell.variant, 100);
                next[idx].flags = FLAG_WET;
            }
        }
    }

    /// A seed a flower set glides down and away from it, every other tick, and lands on the
    /// first ground it meets. On the plant it was set on, it drops off the edge of the head or
    /// rolls along it, turning where it is boxed in. In the air it sails two across for one
    /// down, turning away from a plant it is heading into. Landed, it is an ordinary seed: it
    /// falls through water, and roots where it lies if it is watered.
    ///
    /// Only the flight bits are written, onto the cell as it stands in `next`: a stale copy of
    /// the flags would undo whatever a reaction did to the seed earlier this tick.
    fn glide_seed(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if self.tick_count % 2 != 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        let mut dir = if cell.flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        let on_plant = self.in_bounds(x, y + 1) && is_plant(old[self.idx(x as u32, (y + 1) as u32)].kind);
        if on_plant {
            if self.glide_into(idx, x + dir, y + 1, cell, old, next)
                || self.glide_into(idx, x + dir, y, cell, old, next)
            {
                return;
            }
            next[idx].flags ^= FLAG_DRIFT_EAST;
            return;
        }
        // Every other step sails level, so a seed travels twice as far as it drops. At one
        // across for one down it landed inside its parent's shadow (`PLANT_SPACING` counts
        // the petals, three cells out from the stalk) and sowed a plant on 3 of 16 gardens;
        // at two across, on 14 of 16.
        let dy = if (self.tick_count >> 1) % 2 == 0 { 0 } else { 1 };
        if self.in_bounds(x + dir, y + dy) && is_plant(old[self.idx((x + dir) as u32, (y + dy) as u32)].kind) {
            dir = -dir;
            next[idx].flags ^= FLAG_DRIFT_EAST;
        }
        if self.glide_into(idx, x + dir, y + dy, cell, old, next)
            || self.glide_into(idx, x, y + 1, cell, old, next)
        {
            return;
        }
        next[idx].flags &= !(FLAG_WINDBORNE | FLAG_DRIFT_EAST);
    }

    /// A seed a meteor flung out of its head: up and away from the rock, over, and down. From the first
    /// thing it comes down on it goes on as a gliding seed does, which rolls it off a plant or lays it to
    /// rest. As in `glide_seed`, only the flight bits are written.
    fn fling_seed(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        let (x, y) = self.xy(idx);
        let below = if self.in_bounds(x, y + 1) { old[self.idx(x as u32, (y + 1) as u32)].kind } else { Material::Wall as u8 };
        let clear = below == Material::Empty as u8 || is_gas(below) || below == Material::Pollen as u8;
        if cell.age < SEED_FALLS && (clear || cell.age < SEED_FLUNG) {
            for (dx, dy) in self.ride_fling(cell) {
                if self.glide_into(idx, x + dx, y + dy, cell, old, next) {
                    return;
                }
            }
            if clear {
                return;
            }
        }
        next[idx].flags &= !FLAG_FLUNG;
    }

    /// Where a flung seed, or the husk flying with it, tries to go this tick, best first.
    fn ride_fling(&mut self, cell: Cell) -> [(i32, i32); 3] {
        let away = if cell.flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        if cell.age < SEED_FLUNG {
            return [(away, if self.chance(3) { 0 } else { -1 }), (away, 0), (0, -1)];
        }
        if cell.age < SEED_ARCS {
            return [(away, if self.chance(4) { 1 } else { 0 }), (away, 1), (0, 1)];
        }
        [(if self.chance(3) { 0 } else { away }, 1), (0, 1), (away, 1)]
    }

    /// A gliding seed moves only into open air: a cell that is empty or gas at both ends of
    /// the tick. `try_move` counts a cell free if it was empty in `old`, and water that flowed
    /// in first would be deleted under it, the way `try_fall` already guards against for a
    /// falling grain (`a_gliding_seed_never_deletes_water_that_just_flowed_under_it`). Gas
    /// stays passable, as it is for a drifting mote: refusing it grounded seeds in the mist a
    /// watering throws, and sowing fell from 14 of 16 gardens to 9.
    fn glide_into(&self, idx: usize, nx: i32, ny: i32, cell: Cell, old: &[Cell], next: &mut [Cell]) -> bool {
        if !self.in_bounds(nx, ny) {
            return false;
        }
        let target = self.idx(nx as u32, ny as u32);
        let open = |c: Cell| c.is_empty() || is_gas(c.kind);
        open(old[target]) && open(next[target]) && self.try_move(idx, nx, ny, cell, old, next, true)
    }

    fn update_stem(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Stem as u8 || next[idx].flags & FLAG_FROZEN != 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        if !self.stem_has_footing(x, y, old) {
            // A stalk segment with nothing holding it up falls, so cut plants collapse.
            self.update_powder(idx, cell, old, next, 1);
            return;
        }
        // Only the growing tip carries budget above the mature level.
        if cell.energy <= 20 || y == 0 {
            return;
        }
        let above = self.idx(x as u32, (y - 1) as u32);
        if !is_growable(old[above].kind) || !is_growable(next[above].kind) || !self.chance(STEM_GROWS) {
            return;
        }
        let cosmic = cell.flags & FLAG_COSMIC != 0;
        if cell.energy > 75 {
            next[above] = Cell::new(Material::Stem as u8, cell.variant, cell.energy - 55);
            next[above].flags = if cosmic { FLAG_COSMIC } else { 0 };
            self.unfurl_leaf(x, y, cell, old, next);
        } else {
            next[above] = Cell::new(
                Material::Flower as u8,
                cell.variant,
                if cosmic { BLOOM_ENERGY_COSMIC } else { BLOOM_ENERGY },
            );
            next[above].flags = FLAG_ROOTED | if cosmic { FLAG_COSMIC } else { 0 };
        }
        next[idx].energy = 20;
    }

    /// A stalk stands on its own base, or clings to a neighbouring stalk cell that
    /// has its own footing. Leaves ride entirely on the second rule; cutting the
    /// stalk takes both away at once, so a severed plant still collapses whole.
    fn stem_has_footing(&self, x: i32, y: i32, old: &[Cell]) -> bool {
        if y + 1 >= self.height as i32 {
            return true;
        }
        if !old[self.idx(x as u32, (y + 1) as u32)].is_empty() {
            return true;
        }
        for dx in [-1i32, 1] {
            let nx = x + dx;
            if !self.in_bounds(nx, y) {
                continue;
            }
            let side = old[self.idx(nx as u32, y as u32)];
            if side.kind != Material::Stem as u8 && side.kind != Material::Flower as u8 {
                continue;
            }
            if !old[self.idx(nx as u32, (y + 1) as u32)].is_empty() {
                return true;
            }
            // A leaf two cells long: its tip holds to the leaf cell beside the stalk, which holds
            // to the stalk. One cell further and no more, so a cut stalk still takes its leaves.
            let fx = nx + dx;
            if side.kind == Material::Stem as u8 && self.in_bounds(fx, y) {
                let far = old[self.idx(fx as u32, y as u32)];
                if far.kind == Material::Stem as u8 && !old[self.idx(fx as u32, (y + 1) as u32)].is_empty() {
                    return true;
                }
            }
        }
        false
    }

    /// A flower cell stands on whatever is under it, as a stalk segment does. A petal also
    /// hangs from its crown, found at the offset its bloom shape opened it at, so a whole head
    /// is held by the one cell sitting on the stalk's tip. The crown gets no sideways hold: a
    /// cosmos has petals beside and under its crown, and the head would hold itself up.
    fn flower_has_footing(&self, x: i32, y: i32, cell: Cell, old: &[Cell]) -> bool {
        if y + 1 >= self.height as i32 || !old[self.idx(x as u32, (y + 1) as u32)].is_empty() {
            return true;
        }
        if cell.flags & FLAG_ROOTED != 0 {
            return false;
        }
        BLOOM_SHAPES[usize::from(cell.variant) & 7].iter().any(|&(dx, dy)| {
            let (cx, cy) = (x - dx, y - dy);
            if !self.in_bounds(cx, cy) {
                return false;
            }
            let crown = old[self.idx(cx as u32, cy as u32)];
            crown.kind == Material::Flower as u8
                && crown.flags & FLAG_ROOTED != 0
                && crown.variant == cell.variant
        })
    }

    /// Leaves unfurl as the stalk climbs, so a grown plant reads as a plant instead
    /// of a bare pole. Placement is a pure function of height — no RNG — so it
    /// cannot desynchronise the two engines. Leaf energy stays under the growth
    /// threshold, so a leaf never climbs a stalk of its own.
    fn unfurl_leaf(&self, x: i32, y: i32, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        // A leaf at every third segment counted from the plant's base, alternating sides, the lower
        // ones two cells long (`docs/decisions/0025-garden-pacing.md`). A leaf on every segment
        // reads as a zipper rather than a plant, and the longer lower leaves keep a short plant
        // from going leafless. The segment is the run of stalk under this cell.
        let mut segment = 0;
        while segment < LEAF_SCAN
            && y + 1 + segment < self.height as i32
            && old[self.idx(x as u32, (y + 1 + segment) as u32)].kind == Material::Stem as u8
        {
            segment += 1;
        }
        if segment % LEAF_EVERY != 1 {
            return;
        }
        let side = if (segment / LEAF_EVERY + x) % 2 == 0 { -1 } else { 1 };
        for reach in 1..=if segment <= LEAF_LONG_UP_TO { 2 } else { 1 } {
            let lx = x + side * reach;
            if !self.in_bounds(lx, y) {
                return;
            }
            let leaf = self.idx(lx as u32, y as u32);
            if !is_growable(old[leaf].kind) || !is_growable(next[leaf].kind) {
                return;
            }
            next[leaf] = Cell::new(Material::Stem as u8, cell.variant, 12);
            next[leaf].flags = cell.flags & FLAG_COSMIC;
        }
    }

    /// Whether another head is open within reach of a crown at (x, y): a rooted crown with a petal
    /// beside it, last tick or already this one, so two buds never open side by side on the same
    /// tick. A neighbour of another species is open while any petal of its head is still on: petals
    /// shed one at a time, and a bud that read it as done once the petals round its crown had gone
    /// would open into cells its outer petals still hold. Not for one of the same species, whose
    /// petals cannot be told from the bud's own: two sunflowers would read each other's heads as
    /// their own and stall.
    fn head_in_reach(&self, x: i32, y: i32, variant: u8, old: &[Cell], next: &[Cell]) -> bool {
        for cy in (y - HEAD_REACH_Y).max(0)..=(y + HEAD_REACH_Y).min(self.height as i32 - 1) {
            for cx in (x - HEAD_REACH_X).max(0)..=(x + HEAD_REACH_X).min(self.width as i32 - 1) {
                if cx == x && cy == y {
                    continue;
                }
                let at = self.idx(cx as u32, cy as u32);
                for cells in [old, next] {
                    let other = cells[at];
                    if other.kind == Material::Flower as u8
                        && other.flags & FLAG_ROOTED != 0
                        && (self.own_petal_beside(cx, cy, other.variant, cells)
                            || (other.variant != variant && self.head_still_on(cx, cy, other.variant, cells)))
                    {
                        return true;
                    }
                }
            }
        }
        false
    }

    /// Whether any petal of the head on the crown at (x, y) is still on. A dry seed head is over, or the
    /// buds near it would wait for good.
    fn head_still_on(&self, x: i32, y: i32, variant: u8, cells: &[Cell]) -> bool {
        BLOOM_SHAPES[usize::from(variant) & 7].iter().any(|&(dx, dy)| {
            self.in_bounds(x + dx, y + dy) && {
                let petal = cells[self.idx((x + dx) as u32, (y + dy) as u32)];
                petal.kind == Material::Flower as u8 && petal.variant == variant && petal.flags & FLAG_HUSK == 0
            }
        })
    }

    /// Whether the crown at (x, y) has a petal of its own beside it: one of its species, on a face
    /// its head opens. Any Flower would do on level ground, but a neighbour's petal can touch a bud
    /// on a taller stalk, and read as the bud's own it would make the bud look open: the neighbour
    /// stalls half-open waiting on it, and the bud, no longer waiting, drains to nothing.
    fn own_petal_beside(&self, x: i32, y: i32, variant: u8, cells: &[Cell]) -> bool {
        let shape = BLOOM_SHAPES[usize::from(variant) & 7];
        [(0, -1), (-1, 0), (1, 0)].iter().any(|&(dx, dy)| {
            self.in_bounds(x + dx, y + dy) && shape.contains(&(dx, dy)) && {
                let petal = cells[self.idx((x + dx) as u32, (y + dy) as u32)];
                petal.kind == Material::Flower as u8 && petal.variant == variant && petal.flags & FLAG_HUSK == 0
            }
        })
    }

    /// The crown of the seed head that a petal at `idx` belongs to, or would if it dried.
    fn seed_head_crown(&self, idx: usize, cells: &[Cell]) -> Option<usize> {
        let (x, y) = self.xy(idx);
        let species = usize::from(cells[idx].variant) & 7;
        BLOOM_SHAPES[species][..SEED_HEADS[species]].iter().find_map(|&(dx, dy)| {
            if !self.in_bounds(x - dx, y - dy) {
                return None;
            }
            let at = self.idx((x - dx) as u32, (y - dy) as u32);
            let crown = cells[at];
            (crown.kind == Material::Flower as u8
                && crown.flags & FLAG_ROOTED != 0
                && crown.variant == cells[idx].variant)
                .then_some(at)
        })
    }

    /// The cell that takes in the water touching `idx`. Down the middle of a dry seed head that is the
    /// crown, or its husk would keep the rain off it and watering would no longer bring a spent flower
    /// back. Only the middle, so a head catches no more rain than its crown alone did: a light rain
    /// is meant to leave a spent garden asleep (`docs/decisions/0025-garden-pacing.md`).
    fn drinks_for(&self, idx: usize, old: &[Cell], next: &[Cell]) -> usize {
        if old[idx].kind != Material::Flower as u8 || old[idx].flags & FLAG_HUSK == 0 {
            return idx;
        }
        match self.seed_head_crown(idx, old) {
            Some(crown)
                if crown % self.width as usize == idx % self.width as usize
                    && next[crown].kind == Material::Flower as u8 =>
            {
                crown
            }
            _ => idx,
        }
    }

    /// A crown about to open again first sheds what is left of its seed head. Whether it had any.
    fn shed_seed_head(&self, x: i32, y: i32, variant: u8, old: &[Cell], next: &mut [Cell]) -> bool {
        let species = usize::from(variant) & 7;
        let mut shed = false;
        for &(dx, dy) in &BLOOM_SHAPES[species][..SEED_HEADS[species]] {
            if !self.in_bounds(x + dx, y + dy) {
                continue;
            }
            let at = self.idx((x + dx) as u32, (y + dy) as u32);
            if !is_husk(old[at], variant) || !is_husk(next[at], variant) || next[at].flags & FLAG_FROZEN != 0 {
                continue;
            }
            next[at] = Cell::new(Material::Pollen as u8, variant, 150);
            next[at].flags = (old[at].flags & FLAG_COSMIC) | FLAG_PETAL;
            shed = true;
        }
        shed
    }

    /// A bud waiting its turn: a rooted crown with no petal open yet and the budget to open. A seed
    /// head watered back to a little energy is not one; it drains back to spent. Nor is a frozen
    /// bud: frost lifts only when a cell's energy runs out, so one that drains nothing would stay
    /// frozen for good.
    fn is_waiting_bud(&self, idx: usize, cells: &[Cell]) -> bool {
        let cell = cells[idx];
        if cell.kind != Material::Flower as u8
            || cell.flags & FLAG_ROOTED == 0
            || cell.flags & FLAG_FROZEN != 0
            || cell.energy <= CROWN_RESERVE
        {
            return false;
        }
        let (x, y) = self.xy(idx);
        !self.own_petal_beside(x, y, cell.variant, cells)
    }

    /// First empty cell around `idx`, scanning the canonical faces from `start`.
    /// Rotating the start spreads pollen off a bloom's whole rim rather than
    /// always puffing from the same corner.
    fn open_face(&self, idx: usize, start: usize, old: &[Cell], next: &[Cell]) -> Option<usize> {
        let (x, y) = self.xy(idx);
        for step in 0..FACE_OFFSETS.len() {
            let (dx, dy) = FACE_OFFSETS[(start + step) % FACE_OFFSETS.len()];
            let nx = x + dx;
            let ny = y + dy;
            if !self.in_bounds(nx, ny) {
                continue;
            }
            let nidx = self.idx(nx as u32, ny as u32);
            if old[nidx].is_empty() && next[nidx].is_empty() {
                return Some(nidx);
            }
        }
        None
    }

    /// Next unfilled cell of this plant's bloom silhouette, in the shape's own order.
    fn next_petal_site(
        &self,
        idx: usize,
        variant: u8,
        old: &[Cell],
        next: &[Cell],
    ) -> Option<usize> {
        let (x, y) = self.xy(idx);
        for &(dx, dy) in BLOOM_SHAPES[usize::from(variant) & 7] {
            let nx = x + dx;
            let ny = y + dy;
            if !self.in_bounds(nx, ny) {
                continue;
            }
            let site = self.idx(nx as u32, ny as u32);
            // A petal may open through the head's own drifting pollen. A mote that lands
            // on top of a bloom is wedged — the bloom is under it, so it cannot fall — and
            // it would otherwise hold the last petal site until it aged out, leaving big
            // heads permanently one petal short at the crest.
            if petal_site_free(old[site]) && petal_site_free(next[site]) {
                return Some(site);
            }
        }
        None
    }

    /// Whether another plant already stands within `PLANT_SPACING`. Checks `next` as well
    /// as `old` so seeds germinating in the same tick still space themselves out.
    fn plant_nearby(&self, x: i32, y: i32, old: &[Cell], next: &[Cell]) -> bool {
        for dy in -PLANT_SPACING..=PLANT_SPACING {
            for dx in -PLANT_SPACING..=PLANT_SPACING {
                if dx == 0 && dy == 0 {
                    continue;
                }
                let nx = x + dx;
                let ny = y + dy;
                if !self.in_bounds(nx, ny) {
                    continue;
                }
                let site = self.idx(nx as u32, ny as u32);
                for candidate in [old[site], next[site]] {
                    if candidate.kind == Material::Stem as u8
                        || candidate.kind == Material::Flower as u8
                    {
                        return true;
                    }
                }
            }
        }
        false
    }

    fn update_flower(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Flower as u8 || next[idx].flags & FLAG_FROZEN != 0 {
            return;
        }
        // A crown that has lost its stalk is no longer rooted: it falls as a loose petal rather
        // than hang in the air, and cannot re-open on the ground or sow seed from there.
        let (x, y) = self.xy(idx);
        if !self.flower_has_footing(x, y, cell, old) {
            next[idx].flags &= !FLAG_ROOTED;
            self.update_powder(idx, cell, old, next, 1);
            return;
        }
        let cosmic = cell.flags & FLAG_COSMIC != 0;

        // The crown is the one cell the stalk produced. It spends the top of its
        // budget unfurling petals into the open air around it, one per beat, so a
        // bloom is watched opening rather than appearing whole. Petals are never
        // rooted, so only the crown ever opens and a head cannot run away.
        // It waits while another head is open within reach, so neighbours take turns.
        if cell.flags & FLAG_ROOTED != 0
            && cell.energy > CROWN_RESERVE
            && cell.age > 12
            && !self.head_in_reach(x, y, cell.variant, old, next)
            && self.chance(if cosmic { PETAL_OPENS_COSMIC } else { PETAL_OPENS })
            && !self.shed_seed_head(x, y, cell.variant, old, next)
        {
            if let Some(petal) = self.next_petal_site(idx, cell.variant, old, next) {
                // A head's arc starts when it opens, not when its bud formed: a bud that waited
                // its turn would otherwise open already past PETAL_SHED_AGE, a seed head at once.
                if !self.own_petal_beside(x, y, cell.variant, old) {
                    next[idx].age = 0;
                }
                next[petal] = Cell::new(Material::Flower as u8, cell.variant, PETAL_ENERGY);
                next[petal].flags = if cosmic { FLAG_COSMIC } else { 0 };
                next[idx].energy = next[idx].energy.saturating_sub(PETAL_COST);
            }
        }

        // Pollen leaves from any open face. Straight up alone would silence a
        // finished bloom outright, because the crown is walled in by its own petals.
        // A bud makes none: one waiting its turn would spend the budget it opens with.
        if cell.energy > POLLEN_RESERVE
            && cell.age > 24
            && cell.flags & FLAG_HUSK == 0
            && (cell.flags & FLAG_ROOTED == 0 || self.own_petal_beside(x, y, cell.variant, old))
            && self.chance(if cosmic { POLLEN_LEAVES_COSMIC } else { POLLEN_LEAVES })
        {
            let start =
                (cell.variant as usize).wrapping_add(cell.age as usize) % FACE_OFFSETS.len();
            if let Some(face) = self.open_face(idx, start, old, next) {
                next[face] = Cell::new(Material::Pollen as u8, cell.variant, 150);
                if cosmic {
                    next[face].flags |= FLAG_COSMIC;
                }
                next[idx].energy = next[idx].energy.saturating_sub(POLLEN_COST);
            }
        }

        // Wilt: a spent petal finally lets go and drifts off as a mote, so an old
        // bloom visibly thins instead of standing perfect forever, and what it sheds
        // can still seed the soil under it. The petals nearest a spent crown dry on the
        // stalk instead, as its seed head, until the flower opens again or a meteor
        // shakes them out. The mote is marked a petal, so it is drawn in its flower's
        // colour rather than as pollen.
        let husk = cell.flags & FLAG_HUSK != 0;
        if cell.flags & FLAG_ROOTED == 0 && (husk || is_spent(cell)) {
            match self.seed_head_crown(idx, old) {
                Some(crown) if husk || is_spent(old[crown]) => next[idx].flags |= FLAG_HUSK,
                _ => {
                    if self.chance(SPENT_PETAL_FALLS) {
                        next[idx] = Cell::new(Material::Pollen as u8, cell.variant, 150);
                        next[idx].flags = (cell.flags & FLAG_COSMIC) | FLAG_PETAL;
                    }
                }
            }
        }
    }

    fn update_moss(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].flags & FLAG_FROZEN != 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        // Dew drip: saturated moss hanging over open air sheds a droplet, spending stored water.
        if cell.flags & FLAG_WET != 0 && cell.energy > 90 && y + 1 < self.height as i32 {
            let below = self.idx(x as u32, (y + 1) as u32);
            if old[below].is_empty() && next[below].is_empty() && self.chance(MOSS_DRIPS_DEW) {
                next[below] = Cell::new(Material::Water as u8, cell.variant, 26);
                next[idx].energy = next[idx].energy.saturating_sub(24);
            }
        }
        let wet = cell.flags & FLAG_WET != 0 || cell.energy > 70;
        if !(wet || self.chance(DRY_MOSS_ACTS)) {
            return;
        }
        // Well-watered moss colonizes in a visible burst instead of one patch at a time.
        let mut spreads_left = if cell.energy > 150 { 2 } else { 1 };
        for nidx in self.neighbor_indices(x, y) {
            let other = old[nidx];
            let damp_substrate = other.flags & FLAG_WET != 0 || other.energy > 40;
            // Ground under a living seed is off limits to moss spreading in as well as
            // to soil greening on its own. Guarding only the latter left the claim
            // porous: a bed still carpeted over, just from the side instead.
            let (nx, ny) = self.xy(nidx);
            let soft_substrate = (other.kind == Material::Soil as u8
                && !self.soil_is_claimed(nx, ny, old))
                || other.kind == Material::Wood as u8;
            let stone_substrate = other.kind == Material::Stone as u8;
            let wall_substrate = other.kind == Material::Wall as u8;
            let mut spread = false;
            if soft_substrate && (cell.energy > 110 || damp_substrate || self.chance(MOSS_SPREADS_SOFT)) {
                next[nidx] = Cell::new(Material::Moss as u8, other.variant, 70);
                next[nidx].flags = if wet { FLAG_WET } else { 0 };
                spread = true;
            } else if stone_substrate && damp_substrate && (cell.energy > 120 || self.chance(MOSS_SPREADS_STONE)) {
                next[nidx] = Cell::new(Material::Moss as u8, other.variant, 58);
                next[nidx].flags = FLAG_WET;
                spread = true;
            } else if wall_substrate
                && damp_substrate
                && cell.energy > 150
                && cell.flags & FLAG_COSMIC != 0
            {
                // A wall is construction, and only moonwater's supercharged growth takes one.
                // "Strongly fed" is not enough: any moss beside a pond is fed past 150 every tick,
                // so plain moss would eat every wall a pond touches — wall to moss to fungus to
                // soil, dissolving the one material the game promises is permanent.
                next[nidx] = Cell::new(Material::Moss as u8, other.variant, 48);
                next[nidx].flags = FLAG_WET;
                spread = true;
            }
            if spread {
                spreads_left -= 1;
                if spreads_left == 0 {
                    return;
                }
            }
        }
        if cell.energy > 150 && self.chance(SPORE_ODDS) {
            for (dx, dy) in SPORE_JUMPS {
                let (tx, ty) = (x + dx, y + dy);
                if !self.in_bounds(tx, ty) {
                    continue;
                }
                if !is_spore_gap(old[self.idx((x + dx / 2) as u32, (y + dy / 2) as u32)].kind) {
                    continue;
                }
                let target = self.idx(tx as u32, ty as u32);
                let other = old[target];
                let soft = (other.kind == Material::Soil as u8 && !self.soil_is_claimed(tx, ty, old))
                    || other.kind == Material::Wood as u8;
                if !soft || next[target].kind != other.kind {
                    continue;
                }
                next[target] = Cell::new(Material::Moss as u8, other.variant, 70);
                next[target].flags = if wet { FLAG_WET } else { 0 };
                return;
            }
        }
    }

    fn update_fungus(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].flags & FLAG_FROZEN != 0 {
            return;
        }
        if cell.flags & FLAG_FRUIT != 0 {
            self.update_mushroom(idx, cell, old, next);
            return;
        }
        let (x, y) = self.xy(idx);
        if !self.chance(FUNGUS_ACTS) {
            return;
        }
        let mut has_food = false;
        for nidx in self.neighbor_indices(x, y) {
            let other = old[nidx];
            let edible = matches!(
                other.kind,
                k if k == Material::Seed as u8
                    || k == Material::Moss as u8
                    || k == Material::Wood as u8
                    || k == Material::Soil as u8
            );
            if edible && other.flags & FLAG_FROZEN == 0 {
                has_food = true;
            }
            if other.kind == Material::Seed as u8
                && other.flags & FLAG_FROZEN == 0
                && (other.flags & FLAG_WET != 0 || other.energy > 70)
                && self.chance(FUNGUS_TAKES_SEED)
            {
                next[nidx] = Cell::new(Material::Fungus as u8, other.variant, 90);
                next[nidx].flags = FLAG_WET;
                return;
            }
            if other.kind == Material::Moss as u8
                && other.flags & FLAG_FROZEN == 0
                && (other.flags & FLAG_WET != 0 || other.energy > 90 || other.age > 120)
                && self.chance(FUNGUS_TAKES_MOSS)
            {
                next[nidx] = Cell::new(Material::Fungus as u8, other.variant, 80);
                next[nidx].flags = other.flags & FLAG_WET;
                return;
            }
            if (other.kind == Material::Wood as u8
                || other.kind == Material::Moss as u8
                || other.kind == Material::Soil as u8)
                && other.flags & FLAG_FROZEN == 0
                && self.chance(FUNGUS_SPREADS)
            {
                // Fairy ring: a cosmic-charged fungus occasionally sows a stardust grain
                // where it would digest, spending its charge on the gift instead of spreading.
                if cell.flags & FLAG_COSMIC != 0 && self.chance(FAIRY_RING_SOWS) {
                    next[nidx] = Cell::new(Material::Stardust as u8, other.variant, 180);
                    next[idx].flags &= !FLAG_COSMIC;
                } else {
                    next[nidx] = Cell::new(Material::Fungus as u8, other.variant, 80);
                }
                return;
            }
        }
        // Fruiting: a mat that is still feeding pushes up a mushroom into the open air above
        // it, as long as there is room for one and none stands near.
        if has_food && cell.age > FRUIT_AGE {
            if let Some(own) = self.fruit_design(x, y, cell, old, next) {
                if self.chance(FRUIT_ODDS) {
                    // Looked up only on a winning roll, and rolls nothing itself.
                    let cone = self.mat_is_charged_near(x, y, old);
                    let design = if cone { FRUIT_COSMIC_DESIGN } else { own };
                    if self.fruit_fits(x, y - 1, design, old, next) {
                        let site = self.idx(x as u32, (y - 1) as u32);
                        next[site] = Cell::new(Material::Fungus as u8, design, 0);
                        next[site].flags = FLAG_FRUIT | FLAG_FRUIT_BASE | if cone { FLAG_COSMIC } else { 0 };
                        return;
                    }
                }
            }
        }
        // Starvation collapse: an old fungus with nothing left to digest crumbles back
        // into fresh soil, closing the soil -> moss -> fungus -> soil loop.
        if cell.age > 600 && !has_food && self.chance(FUNGUS_STARVES) {
            next[idx] = Cell::new(Material::Soil as u8, cell.variant, 0);
        }
    }

    /// The design a mat cell at (x, y) would fruit, if the column above it is clear, last tick
    /// and already this one, from the base to the top of the cap. `fruit_fits` checks the rest.
    fn fruit_design(&self, x: i32, y: i32, cell: Cell, old: &[Cell], next: &[Cell]) -> Option<u8> {
        let design = if cell.flags & FLAG_COSMIC != 0 {
            FRUIT_COSMIC_DESIGN
        } else {
            FRUIT_DESIGNS[usize::from(cell.variant) & 7]
        };
        for dy in 1..=MUSHROOM_HEADROOM[usize::from(design)] + 1 {
            if y - dy < 0 {
                return None;
            }
            let site = self.idx(x as u32, (y - dy) as u32);
            if !petal_site_free(old[site]) || !petal_site_free(next[site]) {
                return None;
            }
        }
        Some(design)
    }

    /// Whether a charged cell of the mat, itself included, lies within reach of the one at (x, y).
    fn mat_is_charged_near(&self, x: i32, y: i32, old: &[Cell]) -> bool {
        for cy in (y - FRUIT_CHARGE_Y).max(0)..=(y + FRUIT_CHARGE_Y).min(self.height as i32 - 1) {
            for cx in (x - FRUIT_CHARGE_X).max(0)..=(x + FRUIT_CHARGE_X).min(self.width as i32 - 1) {
                let other = old[self.idx(cx as u32, cy as u32)];
                if other.kind == Material::Fungus as u8 && other.flags & (FLAG_COSMIC | FLAG_FRUIT) == FLAG_COSMIC {
                    return true;
                }
            }
        }
        false
    }

    /// Whether a mushroom of `design` standing on a base at (x, y) has room for every cell of
    /// its design, and no other mushroom is within reach. The column above the base, the cheap
    /// half, is `fruit_design`'s; this runs only on a winning roll. Without it a stalk foot that
    /// spreads beside the base, the fly agaric's and penny bun's, could land on a bump of mat and
    /// leave the mushroom unfinished for its whole life.
    fn fruit_fits(&self, x: i32, y: i32, design: u8, old: &[Cell], next: &[Cell]) -> bool {
        for &(dx, dy) in MUSHROOM_SHAPES[usize::from(design)] {
            if !self.in_bounds(x + dx, y + dy) {
                return false;
            }
            let site = self.idx((x + dx) as u32, (y + dy) as u32);
            if !petal_site_free(old[site]) || !petal_site_free(next[site]) {
                return false;
            }
        }
        for cy in (y - MUSHROOM_REACH_Y).max(0)..=(y + MUSHROOM_REACH_Y).min(self.height as i32 - 1) {
            for cx in (x - MUSHROOM_REACH_X).max(0)..=(x + MUSHROOM_REACH_X).min(self.width as i32 - 1) {
                let at = self.idx(cx as u32, cy as u32);
                for other in [old[at], next[at]] {
                    if other.kind == Material::Fungus as u8 && other.flags & FLAG_FRUIT != 0 {
                        return false;
                    }
                }
            }
        }
        true
    }

    /// A mushroom. Its base stands on the mat and opens the rest of it, one cell a beat, then
    /// after `MUSHROOM_LIFE` rots back to soil, which the mat feeds on again. Every other cell
    /// hangs from its base, found at the offset its design opened it at, and crumbles to soil
    /// once the base is gone: burnt, rotted, or knocked off a mat that was eaten from under it.
    fn update_mushroom(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Fungus as u8 {
            return;
        }
        let (x, y) = self.xy(idx);
        let design = usize::from(cell.variant) % MUSHROOM_SHAPES.len();
        if cell.flags & FLAG_FRUIT_BASE != 0 {
            let held = y + 1 < self.height as i32
                && holds_mushroom(old[self.idx(x as u32, (y + 1) as u32)].kind);
            if !held || (cell.age > MUSHROOM_LIFE && self.chance(MUSHROOM_WILT)) {
                next[idx] = Cell::new(Material::Soil as u8, cell.variant, 0);
                return;
            }
            if self.chance(MUSHROOM_GROWS) {
                for &(dx, dy) in MUSHROOM_SHAPES[design] {
                    let (nx, ny) = (x + dx, y + dy);
                    if !self.in_bounds(nx, ny) {
                        continue;
                    }
                    let site = self.idx(nx as u32, ny as u32);
                    if petal_site_free(old[site]) && petal_site_free(next[site]) {
                        next[site] = Cell::new(Material::Fungus as u8, cell.variant, 0);
                        next[site].flags = FLAG_FRUIT | (cell.flags & FLAG_COSMIC);
                        break;
                    }
                }
            }
            return;
        }
        if !self.mushroom_base_at(x, y, cell.variant, old) && self.chance(MUSHROOM_CRUMBLES) {
            next[idx] = Cell::new(Material::Soil as u8, cell.variant, 0);
        }
    }

    /// Whether the mushroom cell at (x, y) still has its base, at the offset it opened at.
    fn mushroom_base_at(&self, x: i32, y: i32, variant: u8, old: &[Cell]) -> bool {
        MUSHROOM_SHAPES[usize::from(variant) % MUSHROOM_SHAPES.len()].iter().any(|&(dx, dy)| {
            let (bx, by) = (x - dx, y - dy);
            self.in_bounds(bx, by) && {
                let base = old[self.idx(bx as u32, by as u32)];
                base.kind == Material::Fungus as u8
                    && base.flags & (FLAG_FRUIT | FLAG_FRUIT_BASE) == FLAG_FRUIT | FLAG_FRUIT_BASE
                    && base.variant == variant
            }
        })
    }

    fn update_stardust(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if self.tick_count % 2 == 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        let side = if self.chance(2) { 1 } else { -1 };
        let dirs = [(0, 1), (side, 1), (-side, 0), (side, -1)];
        for (dx, dy) in dirs {
            if self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                return;
            }
        }
    }

    fn update_pollen(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Pollen as u8 {
            return;
        }
        let (x, y) = self.xy(idx);
        let scrap = cell.flags & FLAG_HUSK_SCRAP == FLAG_HUSK_SCRAP;
        if scrap && cell.age < SEED_FALLS {
            for (dx, dy) in self.ride_fling(cell) {
                if self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                    return;
                }
            }
            return;
        }
        if !scrap
            && cell.flags & FLAG_WINDBORNE != 0
            && cell.age < if cell.flags & FLAG_LIFTED != 0 { POLLEN_SETTLES } else { PETAL_SETTLES }
        {
            for (dx, dy) in self.ride_gust(cell) {
                if (dx, dy) != (0, 0) && self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                    return;
                }
            }
            return;
        }
        if cell.age > POLLINATE_AGE && !scrap {
            for dx in [-1, 1] {
                if !self.in_bounds(x + dx, y) || !self.in_bounds(x - dx, y + 1) {
                    continue;
                }
                let flower = old[self.idx((x + dx) as u32, y as u32)];
                if flower.kind != Material::Flower as u8
                    || flower.variant & 7 != cell.variant & 7
                    || flower.flags & FLAG_HUSK != 0
                {
                    continue;
                }
                if !old[self.idx((x - dx) as u32, (y + 1) as u32)].is_empty() {
                    continue;
                }
                if self.chance(POLLINATE_ODDS) {
                    next[idx] = Cell::new(Material::Seed as u8, flower.variant, SET_SEED_ENERGY);
                    // A moonlit flower, or its pollen, sets a cosmic seed, so its garden breeds true.
                    next[idx].flags = ((cell.flags | flower.flags) & FLAG_COSMIC)
                        | FLAG_WINDBORNE
                        | if dx < 0 { FLAG_DRIFT_EAST } else { 0 };
                    return;
                }
                break;
            }
        }
        if self.tick_count % 3 != 0 {
            return;
        }
        // Settled motes mostly rest where they landed instead of jittering sideways.
        let supported =
            y + 1 >= self.height as i32 || !old[self.idx(x as u32, (y + 1) as u32)].is_empty();
        if supported && !self.chance(SETTLED_MOTE_STIRS) {
            return;
        }
        let side = if self.chance(2) { 1 } else { -1 };
        let dirs = [(0, 1), (side, 0), (side, 1), (-side, 0)];
        for (dx, dy) in dirs {
            if self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                return;
            }
        }
    }

    /// Where a mote riding a gust tries to go this tick, best first.
    fn ride_gust(&mut self, cell: Cell) -> [(i32, i32); 3] {
        const STILL: (i32, i32) = (0, 0);
        let away = if cell.flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        let (odd, third) = (self.tick_count % 2 == 1, self.tick_count % 3 == 0);
        if cell.flags & FLAG_LIFTED != 0 {
            if cell.age < POLLEN_RISES {
                if !odd {
                    return [STILL; 3];
                }
                let dx = if self.chance(3) { 0 } else if self.chance(2) { 1 } else { -1 };
                return [(dx, if self.chance(6) { 0 } else { -1 }), (0, -1), STILL];
            }
            if cell.age < POLLEN_HANGS {
                return [STILL; 3];
            }
            if cell.age < POLLEN_BLOWS {
                if self.chance(3) {
                    return [STILL; 3];
                }
                // Against a flower head it climbs over, or it would stick to it.
                return [(away, if self.chance(8) { 1 } else { 0 }), (away, -1), (0, -1)];
            }
        } else {
            if cell.age < PETAL_THROWN {
                return [(away, if self.chance(3) { 0 } else { -1 }), (away, 0), (0, -1)];
            }
            if cell.age < PETAL_SAILS {
                if !odd {
                    return [STILL; 3];
                }
                return [(away, if self.chance(3) { 1 } else { 0 }), (away, 0), (0, 1)];
            }
        }
        if !third {
            return [STILL; 3];
        }
        [(if self.chance(2) { away } else { 0 }, 1), (0, 1), STILL]
    }

    /// A meteor landing at (x, y) shakes petals and pollen off the open flowers near it, and its gust
    /// carries them away from the rock. They are extra: taken from the head, they left a sunflower
    /// ragged, because a head that has finished opening never fills a gap.
    fn shake_flowers(&mut self, x: i32, y: i32, old: &[Cell], next: &mut [Cell]) {
        let mut top = y;
        while top > 0 && top > y - GUST_CLIMBS && !stops_gust(old[self.idx(x as u32, (top - 1) as u32)].kind) {
            top -= 1;
        }
        for fy in (y - GUST_ABOVE).max(0)..=(y + GUST_BELOW).min(self.height as i32 - 1) {
            for fx in (x - GUST_REACH).max(0)..=(x + GUST_REACH).min(self.width as i32 - 1) {
                let idx = self.idx(fx as u32, fy as u32);
                let flower = old[idx];
                if flower.kind != Material::Flower as u8
                    || next[idx].kind != Material::Flower as u8
                    || flower.flags & (FLAG_HUSK | FLAG_FROZEN) != 0
                {
                    continue;
                }
                if flower.flags & FLAG_ROOTED != 0 {
                    self.shake_seed_head((x, top), (fx, fy), flower.variant, old, next);
                    continue;
                }
                let mut faces = [0; 4];
                let mut open = 0;
                for (dx, dy) in [(0, 1), (1, 0), (-1, 0), (0, -1)] {
                    if self.in_bounds(fx + dx, fy + dy) {
                        let face = self.idx((fx + dx) as u32, (fy + dy) as u32);
                        if old[face].is_empty() && next[face].is_empty() {
                            faces[open] = face;
                            open += 1;
                        }
                    }
                }
                if open == 0 || self.is_sheltered(x, top, fx, fy, old) {
                    continue;
                }
                let far = (fx - x).unsigned_abs();
                let petal = self.chance(PETAL_SHAKES + far / PETAL_SHAKES_FADE);
                if !petal && !self.chance(POLLEN_SHAKES + far / POLLEN_SHAKES_FADE) {
                    continue;
                }
                let face = faces[self.rand() as usize % open];
                // A petal keeps its flower's energy, so it is as fresh or as faded as the head it left.
                next[face] = Cell::new(Material::Pollen as u8, flower.variant, if petal { flower.energy } else { 150 });
                next[face].flags = (flower.flags & FLAG_COSMIC)
                    | FLAG_WINDBORNE
                    | if petal { FLAG_PETAL } else { FLAG_LIFTED }
                    | if fx >= x { FLAG_DRIFT_EAST } else { 0 };
            }
        }
    }

    /// A landing at (x, top) shakes the seeds out of the dry head on the crown at (cx, cy) and flings them
    /// away from the rock. The dried petals are the seeds, so a head empties as they go and has no more to
    /// give: a seed never fades, and a head that could always spare one would bury the garden. They leave
    /// from the outside in, or what is left would hang in the air.
    fn shake_seed_head(&mut self, (x, top): (i32, i32), (cx, cy): (i32, i32), variant: u8, old: &[Cell], next: &mut [Cell]) {
        let species = usize::from(variant) & 7;
        let east = if cx >= x { FLAG_DRIFT_EAST } else { 0 };
        let stops = SEED_STOPS.saturating_sub((cx - x).unsigned_abs() / SEED_STOPS_FADE).max(SEED_STOPS_LEAST);
        let mut reached = false;
        for &(dx, dy) in BLOOM_SHAPES[species][..SEED_HEADS[species]].iter().rev() {
            let (hx, hy) = (cx + dx, cy + dy);
            if !self.in_bounds(hx, hy) {
                continue;
            }
            let at = self.idx(hx as u32, hy as u32);
            if !is_husk(old[at], variant) || !is_husk(next[at], variant) {
                continue;
            }
            if !reached && self.is_sheltered(x, top, cx, cy, old) {
                return;
            }
            reached = true;
            if old[at].flags & FLAG_FROZEN != 0 || self.chance(stops) {
                return;
            }
            let mut husks = SEED_HUSKS;
            for (sx, sy) in [(-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0)] {
                if husks == 0 || !self.in_bounds(hx + sx, hy + sy) || self.chance(3) {
                    continue;
                }
                let face = self.idx((hx + sx) as u32, (hy + sy) as u32);
                if old[face].is_empty() && next[face].is_empty() {
                    next[face] = Cell::new(Material::Pollen as u8, variant, 150);
                    next[face].flags = FLAG_WINDBORNE | FLAG_HUSK_SCRAP | east;
                    husks -= 1;
                }
            }
            next[at] = Cell::new(Material::Seed as u8, variant, SET_SEED_ENERGY);
            next[at].flags = (old[at].flags & FLAG_COSMIC) | FLAG_WINDBORNE | FLAG_FLUNG | east;
        }
    }

    /// Whether enough stands between (x, y) and (fx, fy) to stop a gust.
    fn is_sheltered(&self, x: i32, y: i32, fx: i32, fy: i32, old: &[Cell]) -> bool {
        let (dx, dy) = (fx - x, fy - y);
        let steps = dx.abs().max(dy.abs());
        let mut thick = 0;
        for step in 1..steps {
            let at = self.idx((x + dx * step / steps) as u32, (y + dy * step / steps) as u32);
            thick += u32::from(stops_gust(old[at].kind));
        }
        thick >= GUST_SHELTER
    }

    fn update_meteor(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Meteor as u8 {
            return;
        }
        let (x, y) = self.xy(idx);
        if self.try_move(idx, x, y + 1, cell, old, next, true) {
            self.leave_meteor_trail(idx, next);
            return;
        }
        if self.try_move(idx, x + if self.tick_count % 2 == 0 { 1 } else { -1 }, y + 1, cell, old, next, true) {
            self.leave_meteor_trail(idx, next);
            return;
        }
        // Its own shower is not the ground. A rock with a spark or another rock under it hangs a tick
        // and then follows, which is what strings a dab out into a shower. Taken for a landing, the
        // sparks shed by the lowest rocks burst nearly all the rest in the air: 3 of 28 in a default
        // dab came down (`docs/decisions/0034-meteor-shower.md`). It cannot hang for long: a spark
        // burns out, and the lowest rock lands.
        if self.in_bounds(x, y + 1) {
            let below = self.idx(x as u32, (y + 1) as u32);
            let under = next[below].kind;
            if under == Material::Spark as u8 || under == Material::Meteor as u8 {
                return;
            }
            // Nor is a mote: it burns up, and the rock falls on. Taken for a landing, the pollen the first
            // rocks of a shower shake loose burst one in ten of the rest in the air.
            if under == Material::Pollen as u8 {
                next[below] = Cell::empty();
                return;
            }
            // Nor is a splash: it falls through, and the water or lava it meets goes round it.
            if is_airborne(next[below]) {
                next.swap(idx, below);
                return;
            }
            // Moonwater does not quench it, so it lands here; plain water does (`apply_reactions`).
            if is_water_like(under) || under == Material::Lava as u8 {
                self.strike_pond(x, y + 1, under == Material::Lava as u8, next);
            }
        }

        next[idx] = if self.chance(METEOR_LEAVES_STARDUST) {
            Cell::new(Material::Stardust as u8, cell.variant, 180)
        } else {
            Cell::new(Material::Stone as u8, cell.variant, 0)
        };
        self.shake_flowers(x, y, old, next);
        let struck = self.sand_under(x, y, old, next);
        let cracked = self.ice_under(x, y, next);
        for nidx in self.neighbor_indices(x, y) {
            // The strike spares the rest of its shower: a rock can have dropped this tick into a cell
            // that `old` still shows as air, moonwater or sand.
            if next[nidx].kind == Material::Meteor as u8 || is_airborne(next[nidx]) {
                continue;
            }
            // Ice it lands on breaks, and gives fire no hold. A splinter flies on; and where one has just left,
            // `old` still shows ice, which melted would be water out of nothing.
            let ice = next[nidx].kind == Material::Ice as u8;
            if (ice || old[nidx].kind == Material::Ice as u8) && (cracked.is_some() || !ice || next[nidx].flags & FLAG_SPLINTER != 0) {
                continue;
            }
            if cracked.is_some() && old[nidx].is_empty() {
                continue;
            }
            // Nor does it burn or fuse sand it is about to throw, or sand already flying past. The heat
            // fuses the floor of the dent instead (`throw_sand`), and thaws what is frozen as it always does.
            if next[nidx].kind == Material::Sand as u8
                && old[nidx].kind != Material::Glass as u8
                && old[nidx].flags & FLAG_FROZEN == 0
                && (struck.is_some() || next[nidx].flags & FLAG_THROWN != 0)
            {
                continue;
            }
            if old[nidx].kind == Material::Moonwater as u8 {
                next[nidx] = Cell::new(Material::Stardust as u8, old[nidx].variant, 190);
            } else if old[nidx].is_empty() && self.chance(METEOR_SPLASHES_FIRE) {
                next[nidx] = Cell::new(Material::Fire as u8, cell.variant, 190);
            } else if heat_softens_cell(next, nidx, old[nidx], 72) {
                continue;
            } else if old[nidx].kind == Material::Sand as u8
                // A grain thrown out this tick has left nothing here to fuse.
                && next[nidx].kind == Material::Sand as u8
                && self.chance(METEOR_GLASSES_SAND)
            {
                next[nidx] = Cell::new(Material::Glass as u8, old[nidx].variant, 0);
            } else if old[nidx].kind == Material::Glass as u8 {
                // The crack runs one pane-width further than the strike: converting only the cells
                // the meteor touched leaves a two-cell chip nobody would notice.
                next[nidx] = Cell::new(Material::Sand as u8, old[nidx].variant, 0);
                let (nx, ny) = self.xy(nidx);
                for cracked in self.neighbor_indices(nx, ny) {
                    if old[cracked].kind == Material::Glass as u8 {
                        next[cracked] = Cell::new(Material::Sand as u8, old[cracked].variant, 0);
                    }
                }
            } else if old[nidx].kind == Material::Rocket as u8 {
                // A meteor lights the powder it lands on as a star rocket (FLAG_COSMIC): it
                // passes the star through its volley (`light_touching_powder`), and its shell
                // blooms wider and burns out into stardust (`update_spark`). Lit as any flame
                // lights it, the meteor's own lighting never showed: its fire ring lit the
                // powder too, and a meteor-lit charge looked exactly like a fire-lit one.
                next[nidx] = Cell::new(Material::Rocket as u8, old[nidx].variant, 220);
                next[nidx].flags = FLAG_COSMIC;
            } else if is_flammable(old[nidx].kind) {
                next[nidx] = ignited_cell(old[nidx], 230);
            }
        }
        if let Some(ground) = struck {
            self.throw_sand(x, ground, old, next);
        }
        if let Some(ground) = cracked {
            self.crack_ice(x, ground, next);
            self.break_ice(x, ground, next);
        }
    }

    /// The row of the sand a rock landing at (x, y) strikes, through the pebbles and stardust its shower
    /// left on it. Glass lying on sand is the floor of an earlier dent, already shattered by the time the
    /// sand is thrown; any other glass only shatters. Frozen sand holds, and is asked for in `old` because
    /// the rock has thawed what it touches by now.
    fn sand_under(&self, x: i32, y: i32, old: &[Cell], next: &[Cell]) -> Option<i32> {
        for ground in y + 1..=y + 4 {
            if !self.in_bounds(x, ground) {
                return None;
            }
            let at = self.idx(x as u32, ground as u32);
            let cell = next[at];
            if is_pebble(cell) || cell.kind == Material::Stardust as u8 {
                continue;
            }
            let on_sand = || self.in_bounds(x, ground + 1) && next[self.idx(x as u32, (ground + 1) as u32)].kind == Material::Sand as u8;
            let strikes = (cell.kind == Material::Sand as u8 && old[at].flags & FLAG_FROZEN == 0)
                || (cell.kind == Material::Glass as u8 && on_sand());
            return if strikes { Some(ground) } else { None };
        }
        None
    }

    /// A landing on sand digs a dent and throws the sand up out of it, away to both sides. The grains are
    /// only marked here, and go when they are free to (`fly_sand`), so the throw itself makes none and
    /// loses none. A column is dug from its top, and not at all under anything that is not loose.
    fn throw_sand(&mut self, x: i32, ground: i32, old: &[Cell], next: &mut [Cell]) {
        let side = if self.tick_count % 2 == 0 { 1 } else { -1 };
        let last = SAND_DUG.len() as i32 - 1;
        for step in 0..=last * 2 {
            let off = (step + 1) / 2;
            if off == last && self.chance(2) {
                continue;
            }
            let dx = if step % 2 == 1 { side * off } else { -side * off };
            let mut left = SAND_DUG[off as usize];
            for cy in ground - 3..=ground + 4 {
                if !self.in_bounds(x + dx, cy) {
                    continue;
                }
                let at = self.idx((x + dx) as u32, cy as u32);
                if next[at].kind != Material::Sand as u8 {
                    if left == SAND_DUG[off as usize] && lies_loose(next[at]) {
                        continue;
                    }
                    break;
                }
                if old[at].flags & FLAG_FROZEN != 0 {
                    break;
                }
                if next[at].flags & FLAG_THROWN != 0 {
                    continue;
                }
                if left == 0 {
                    if off < 2 && !self.chance(PIT_STAYS_SAND) {
                        next[at] = Cell::new(Material::Glass as u8, next[at].variant, 0);
                    }
                    break;
                }
                let east = if dx == 0 { self.chance(2) } else { dx > 0 };
                next[at].age = (self.rand() % SAND_STARTS as u32) as u16;
                next[at].flags = (next[at].flags & !FLAG_DRIFT_EAST) | FLAG_THROWN | if east { FLAG_DRIFT_EAST } else { 0 };
                left -= 1;
            }
        }
    }

    /// Sand a meteor threw: up in a tall splash, over, and down, then one low hop outward from where it
    /// comes down on sand. It counts as flying until it lies still, and moves only into open air: a grain that
    /// falls as other sand does can overwrite another, or be overwritten (`try_move`).
    fn fly_sand(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Sand as u8 {
            return;
        }
        let (x, y) = self.xy(idx);
        let away = if cell.flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        let at = |dx: i32, dy: i32| self.in_bounds(x + dx, y + dy).then(|| self.idx((x + dx) as u32, (y + dy) as u32));
        let is_sand = |c: Cell| c.kind == Material::Sand as u8;
        let (above, beside, below) = (at(0, -1), at(away, 0), at(0, 1));
        // Under other sand it waits its turn, or the grains above drop into the gap it leaves and the bed
        // fills with holes. One that waits long goes late, when there is only a hop left in it.
        if cell.age < SAND_CLIMBS
            && above.is_some_and(|i| is_sand(next[i]))
            && !beside.is_some_and(|i| next[i].is_empty())
        {
            next[idx].age = if self.chance(BURIED_SAND_LATE) { SAND_CLIMBS } else { cell.age % SAND_STARTS };
            return;
        }
        if (SAND_FALLS..SAND_HOPS).contains(&cell.age) || cell.age >= HOP_FALLS {
            next[idx].age = HOP_FALLS;
        }
        for (dx, dy) in self.ride_throw(cell.age, away) {
            let open = self.in_bounds(x + dx, y + dy) && next[self.idx((x + dx) as u32, (y + dy) as u32)].is_empty();
            if open && self.try_move(idx, x + dx, y + dy, cell, old, next, true) {
                return;
            }
        }
        if cell.age < SAND_TOPS || (SAND_HOPS..HOP_RUNS).contains(&cell.age) {
            return;
        }
        let on_sand = below.is_some_and(|i| is_sand(next[i]) && next[i].flags & FLAG_THROWN == 0);
        if cell.age < SAND_FALLS && on_sand && !self.chance(THROWN_SAND_LANDS) {
            next[idx].age = SAND_HOPS + (self.rand() % SAND_STARTS as u32) as u16;
            return;
        }
        next[idx].flags &= !(FLAG_THROWN | FLAG_DRIFT_EAST);
    }

    /// Where thrown sand tries to go this tick, best first.
    fn ride_throw(&mut self, age: u16, away: i32) -> [(i32, i32); 4] {
        const STILL: (i32, i32) = (0, 0);
        let settle = [(0, 1), (away, 1), (-away, 1), STILL];
        if age < SAND_CLIMBS {
            return [(if self.chance(3) { away } else { 0 }, -1), (0, -1), (away, -1), (away, 0)];
        }
        if age < SAND_TOPS {
            return [(if self.chance(2) { away } else { 0 }, if self.chance(2) { -1 } else { 0 }), (away, 0), STILL, STILL];
        }
        if age < SAND_FALLS {
            return [(if self.chance(3) { away } else { 0 }, 1), (0, 1), (away, 1), STILL];
        }
        if age < SAND_HOPS {
            return settle;
        }
        if age < HOP_CLIMBS {
            return [(away, -1), (0, -1), (away, 0), STILL];
        }
        if age < HOP_RUNS {
            return [(away, if self.chance(3) { -1 } else { 0 }), (away, 0), STILL, STILL];
        }
        if age < HOP_FALLS {
            return [(if self.chance(4) { 0 } else { away }, 1), (away, 1), (0, 1), STILL];
        }
        settle
    }

    /// The row of the ice a rock landing at (x, y) strikes, through the pebbles and stardust its shower left
    /// on it and the splinters skating by. A piece still lying where it broke is ice yet.
    fn ice_under(&self, x: i32, y: i32, next: &[Cell]) -> Option<i32> {
        for ground in y + 1..=y + 4 {
            if !self.in_bounds(x, ground) {
                return None;
            }
            let cell = next[self.idx(x as u32, ground as u32)];
            let ice = cell.kind == Material::Ice as u8;
            let skating = ice && cell.flags & FLAG_SPLINTER != 0 && cell.age >= SPLINTER_GOES;
            if is_pebble(cell) || cell.kind == Material::Stardust as u8 || skating {
                continue;
            }
            return if ice { Some(ground) } else { None };
        }
        None
    }

    /// A star of cracks through the ice under a landing, one for all the rocks that land together.
    fn crack_ice(&mut self, x: i32, ground: i32, next: &mut [Cell]) {
        for cy in ground - 2..ground + 9 {
            for cx in x - CRACK_SHARED..=x + CRACK_SHARED {
                if !self.in_bounds(cx, cy) {
                    continue;
                }
                let cell = next[self.idx(cx as u32, cy as u32)];
                if cell.kind == Material::Ice as u8 && cell.flags & FLAG_CRACKED != 0 && cell.age < CRACK_FRESH {
                    return;
                }
            }
        }
        for (ax, ay, steps) in CRACK_ARMS {
            let steps = steps - 6 + (self.rand() % 12) as i32;
            self.crack_arm((x, ground), (ax, ay), steps, 0, true, next);
        }
    }

    /// One arm of the star, `late` steps out from the strike: straight for a few cells, then a kink, with one
    /// fork. One that runs under the surface keeps to a sheet however thin; the others go through and stop.
    fn crack_arm(&mut self, (x, y): (i32, i32), (ax, ay): (i32, i32), steps: i32, late: i32, forks: bool, next: &mut [Cell]) {
        let (mut px, mut py) = (x * 100, y * 100);
        let (mut kx, mut ky) = (ax, ay);
        let fork = 5 + (self.rand() % 8) as i32;
        for step in 0..steps {
            if step % 4 == 0 {
                kx = ax + ((self.rand() % 7) as i32 - 3) * 13;
                ky = ay + ((self.rand() % 7) as i32 - 3) * 13;
            }
            px += kx;
            py += ky;
            let (cx, cy) = ((px + 50).div_euclid(100), (py + 50).div_euclid(100));
            if cy < y {
                py = y * 100;
                continue;
            }
            let is_ice = |&row: &i32| self.cell_or_wall(cx, row, next).kind == Material::Ice as u8;
            let back = if ay < CRACK_SHALLOW { CRACK_BENDS } else { 0 };
            let Some(row) = (cy..=cy + CRACK_BENDS).find(is_ice).or_else(|| (cy - back..cy).rev().find(is_ice)) else {
                // The strike itself may have opened the first few.
                if step < 5 {
                    continue;
                }
                return;
            };
            if row < cy {
                ky = -ky.abs();
            }
            if row != cy {
                py = row * 100;
            }
            let at = self.idx(cx as u32, row as u32);
            if next[at].flags & FLAG_SPLINTER != 0 {
                continue;
            }
            let wait = ((late + step) / CRACK_STEPS_A_TICK) as u16;
            next[at].age = CRACK_SHOWS - wait;
            next[at].flags |= FLAG_CRACKED;
            if forks && ay < CRACK_SHALLOW && step > 4 && self.chance(CRACK_LOOSENS) {
                self.loosen_ice(cx, y, ax > 0, wait, next);
            }
            if forks && step == fork {
                let slant = if ay > CRACK_SHALLOW { ay * 4 / 10 } else { ay + 60 };
                self.crack_arm((cx, row), (ax * 7 / 10, slant), steps * 45 / 100, late + step, false, next);
            }
        }
    }

    /// The bit of surface over a crack comes away just after the crack has gone by.
    fn loosen_ice(&mut self, x: i32, ground: i32, east: bool, wait: u16, next: &mut [Cell]) {
        for cy in ground - 2..=ground + 2 {
            if !self.in_bounds(x, cy) {
                continue;
            }
            let at = self.idx(x as u32, cy as u32);
            if next[at].kind != Material::Ice as u8 {
                continue;
            }
            let bare = !self.in_bounds(x, cy - 1) || lies_loose(next[self.idx(x as u32, (cy - 1) as u32)]);
            if bare && next[at].flags & FLAG_SPLINTER == 0 {
                next[at].age = SPLINTER_GOES - 3 - wait - (self.rand() % 3) as u16;
                next[at].flags = splinter_flags(next[at].flags, east);
            }
            return;
        }
    }

    /// The pieces the strike itself breaks off, marked where they lie. As with sand, a column is broken from
    /// its top, and not at all under anything that is not loose.
    fn break_ice(&mut self, x: i32, ground: i32, next: &mut [Cell]) {
        let side = if self.tick_count % 2 == 0 { 1 } else { -1 };
        let last = ICE_BROKEN.len() as i32 - 1;
        for step in 0..=last * 2 {
            let off = (step + 1) / 2;
            if off == last && self.chance(2) {
                continue;
            }
            let dx = if step % 2 == 1 { side * off } else { -side * off };
            let mut left = ICE_BROKEN[off as usize];
            for cy in ground - 3..=ground + 5 {
                if !self.in_bounds(x + dx, cy) {
                    continue;
                }
                let at = self.idx((x + dx) as u32, cy as u32);
                if next[at].kind != Material::Ice as u8 {
                    if left == ICE_BROKEN[off as usize] && lies_loose(next[at]) {
                        continue;
                    }
                    break;
                }
                if next[at].flags & FLAG_SPLINTER != 0 {
                    continue;
                }
                if left == 0 {
                    break;
                }
                let east = if dx == 0 { self.chance(2) } else { dx > 0 };
                next[at].age = SPLINTER_GOES - 7 - off as u16 - (self.rand() % 4) as u16;
                next[at].flags = splinter_flags(next[at].flags, east);
                left -= 1;
            }
        }
    }

    fn cell_or_wall(&self, x: i32, y: i32, cells: &[Cell]) -> Cell {
        if self.in_bounds(x, y) {
            cells[self.idx(x as u32, y as u32)]
        } else {
            Cell::new(Material::Wall as u8, 0, 0)
        }
    }

    /// A splinter of ice: it lies where it broke, then hops out of the dent and skates away over the ice,
    /// slower and slower, and is ice again where it stops. Off an edge it drops. On anything but ice it grates
    /// to a stop and melts to a drop, or one splinter in a garden or a pond would freeze it.
    fn skate_splinter(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Ice as u8 || cell.age < SPLINTER_GOES {
            return;
        }
        if cell.age == SPLINTER_GOES {
            next[idx].age = SPLINTER_GOES + 1 + (self.rand() % SPLINTER_STARTS as u32) as u16;
            return;
        }
        let (x, y) = self.xy(idx);
        let away = if cell.flags & FLAG_DRIFT_EAST != 0 { 1 } else { -1 };
        let is_ice = |c: Cell| c.kind == Material::Ice as u8;
        let above = self.cell_or_wall(x, y - 1, next);
        let below = self.cell_or_wall(x, y + 1, next);
        let settled = !below.is_empty() && !(is_ice(below) && below.flags & FLAG_SPLINTER != 0);
        let ahead_open = self.cell_or_wall(x + away, y, next).is_empty();
        // Under other ice with no way out it waits its turn, and in the end stays. Not over a gap, or the ice
        // it holds up roofs a hole.
        if is_ice(above) && !ahead_open && !below.is_empty() {
            next[idx].age = cell.age;
            if settled && self.chance(BURIED_SPLINTER_STAYS) {
                next[idx].flags &= !(FLAG_SPLINTER | FLAG_DRIFT_EAST);
            }
            return;
        }
        if cell.age >= SPLINTER_SLOWS && is_water_like(below.kind) {
            next[idx] = Cell::new(Material::Water as u8, cell.variant, ICE_TEMP);
            next[idx].flags = cell.flags & FLAG_SPRING_WATER;
            return;
        }
        let pace = if below.is_empty() || cell.age < SPLINTER_SLOWS {
            2
        } else if cell.age < SPLINTER_DRAGS {
            1
        } else if cell.age < SPLINTER_STOPS {
            (cell.age & 1) as i32
        } else {
            if is_ice(below) && settled {
                next[idx].flags &= !(FLAG_SPLINTER | FLAG_DRIFT_EAST);
            } else if settled && self.chance(SPLINTER_MELTS) {
                next[idx] = Cell::new(Material::Water as u8, cell.variant, ICE_TEMP);
                next[idx].flags = cell.flags & FLAG_SPRING_WATER;
            }
            return;
        };
        let (mut cx, mut cy) = (x, y);
        for _ in 0..pace {
            let open = |dx: i32, dy: i32| self.cell_or_wall(cx + dx, cy + dy, next).is_empty();
            let (down, out) = (open(0, 1), open(away, 1));
            if down {
                if out && (cell.age < SPLINTER_DRAGS || self.chance(SPLINTER_FALLS_OUT)) {
                    cx += away;
                }
                cy += 1;
            } else if open(away, 0) {
                cx += away;
            } else if open(0, -1) && open(away, -1) {
                cx += away;
                cy -= 1;
            } else if open(0, -1) && cell.age < SPLINTER_CLIMBS {
                cy -= 1;
            } else {
                next[idx].age = next[idx].age.max(SPLINTER_DRAGS);
                break;
            }
        }
        let under = self.cell_or_wall(cx, cy + 1, next);
        if !is_ice(under) && !under.is_empty() {
            next[idx].age = cell.age + SPLINTER_GRATES;
        }
        if (cx, cy) != (x, y) {
            self.try_move(idx, cx, cy, cell, old, next, true);
        }
    }

    /// A meteor occasionally sheds a spark from the cell it just left, flung straight down or
    /// down and out to either side, so a shower's tail fans into a glittering cone. Trail
    /// sparks age out fast, light only rocket fuses and oil (Spark is excluded from `is_hot`),
    /// and hiss to steam over water.
    ///
    /// Flung straight down only, into the cell the meteor is about to strike, they would meet
    /// nothing its impact does not light the same tick. Fanned, they reach a fuse or a slick the
    /// meteor only passes.
    fn leave_meteor_trail(&mut self, vacated: usize, next: &mut [Cell]) {
        if next[vacated].is_empty() && self.chance(METEOR_TRAIL_SPARKS) {
            let dir = SPARK_DOWN - 1 + (self.rand() % 3) as u8;
            next[vacated] = Cell::new(Material::Spark as u8, dir, 90);
        }
    }

    fn update_rocket(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Rocket as u8 || next[idx].energy == 0 {
            return;
        }
        let (x, y) = self.xy(idx);
        next[idx].energy = next[idx].energy.saturating_sub(10);
        if next[idx].energy <= 96 || y == 0 {
            self.burst_rocket(idx, x, y, cell, old, next);
            return;
        }
        self.light_touching_powder(x, y, old, next, cell.flags & FLAG_COSMIC != 0);
        let sway = if self.chance(ROCKET_SWAYS) {
            if self.tick_count % 2 == 0 { 1 } else { -1 }
        } else {
            0
        };
        let flying = next[idx];
        let mut moved = false;
        let mut nx = x;
        for (dx, dy) in [(sway, -1), (0, -1), (-sway, -1)] {
            if self.try_move(idx, x + dx, y + dy, flying, old, next, true) {
                moved = true;
                nx = x + dx;
                break;
            }
        }
        if !moved && self.try_thrust(idx, x, y - 1, flying, old, next) {
            moved = true;
        }
        if !moved {
            self.burst_rocket(idx, x, y, cell, old, next);
            return;
        }
        // A second straight-up step per tick gives the ascent a real whoosh.
        let climbed = self.idx(nx as u32, (y - 1) as u32);
        self.try_move(climbed, nx, y - 2, flying, old, next, true);
        if next[idx].is_empty() {
            if self.chance(ROCKET_SHEDS_SPARK) {
                next[idx] = Cell::new(Material::Spark as u8, SPARK_DOWN, 110);
            } else if self.chance(ROCKET_SHEDS_SMOKE) {
                next[idx] = Cell::new(Material::Smoke as u8, cell.variant, 70);
            }
        }
    }

    /// A lit grain lights the unlit powder it touches, the way a flame does. Grains fly
    /// (`try_thrust`), so the ones at the lit end of a line leave and nothing else carries the
    /// light: this relays it directly, so a whole charge goes up and a line burns its length as a
    /// wave of launches. Four neighbours, no roll; the same 220 fuse a flame or a spark lights. A
    /// star rocket passes its star to every grain it touches, lit or not, so the star runs through
    /// the whole volley; passed only to unlit grains, it races the meteor's own fire ring for the
    /// charge.
    fn light_touching_powder(&self, x: i32, y: i32, old: &[Cell], next: &mut [Cell], star: bool) {
        for (dx, dy) in [(0, -1), (0, 1), (-1, 0), (1, 0)] {
            let (nx, ny) = (x + dx, y + dy);
            if !self.in_bounds(nx, ny) {
                continue;
            }
            let n = self.idx(nx as u32, ny as u32);
            let unlit = |c: Cell| c.kind == Material::Rocket as u8 && c.energy == 0;
            if unlit(old[n]) && unlit(next[n]) {
                next[n].energy = 220;
            }
            if star && next[n].kind == Material::Rocket as u8 && next[n].energy > 0 {
                next[n].flags |= FLAG_COSMIC;
            }
        }
    }

    /// A lit grain shoves straight up through its own charge instead of taking it for a
    /// ceiling. A grain that burst whenever anything sat above it made a lit pile go off where
    /// it lay: at the default brush, 2 grains of ~24 flew and 12 burst on the ground, most of
    /// them under the very flame that lit them. It trades places, so nothing is deleted.
    ///
    /// The cell has to be part of the charge at BOTH ends of the tick. `old` is the guard every
    /// rule reads: it keeps the shove to what was already there when the tick began, so it
    /// never shoves something that has only just caught fire or wandered in. `next` is needed
    /// too, because the grain ahead leaves its trail in the cell it vacates THIS tick — once
    /// powder and flame were shoved, that trail was the commonest thing a following grain
    /// burst under. Anything else — sand, wall, a lid — is still a ceiling, and the grain
    /// bursts under it.
    fn try_thrust(&self, idx: usize, nx: i32, ny: i32, cell: Cell, old: &[Cell], next: &mut [Cell]) -> bool {
        if !self.in_bounds(nx, ny) || next[idx].kind != cell.kind {
            return false;
        }
        let target = self.idx(nx as u32, ny as u32);
        if !is_rocket_charge(old[target].kind) || !is_rocket_charge(next[target].kind) {
            return false;
        }
        let moving = next[idx];
        next[idx] = next[target];
        next[target] = moving;
        true
    }

    fn burst_rocket(&mut self, idx: usize, x: i32, y: i32, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        // The star as the rocket stands now: a grain handed the star this tick by the volley beside
        // it bursts as a star shell (reading `cell` would throw a plain one).
        let star = next[idx].flags & FLAG_COSMIC;
        next[idx] = Cell::new(Material::Stardust as u8, cell.variant, 200);
        for (dir, (dx, dy)) in SPARK_DIRS.iter().enumerate() {
            for dist in 1..=2 {
                let (nx, ny) = (x + dx * dist, y + dy * dist);
                if !self.in_bounds(nx, ny) {
                    continue;
                }
                let nidx = self.idx(nx as u32, ny as u32);
                let other = old[nidx];
                if other.is_empty() && next[nidx].is_empty() {
                    next[nidx] =
                        Cell::new(Material::Spark as u8, dir as u8, if dist == 1 { 235 } else { 215 });
                    next[nidx].flags = star;
                } else if dist == 1 && is_flammable(other.kind) && self.chance(BURST_IGNITES) {
                    next[nidx] = ignited_cell(other, 200);
                }
            }
        }
    }

    fn update_spark(&mut self, idx: usize, cell: Cell, old: &[Cell], next: &mut [Cell]) {
        if next[idx].kind != Material::Spark as u8 {
            return;
        }
        next[idx].energy = next[idx].energy.saturating_sub(10);
        if next[idx].energy < COLD_CHAR_ENERGY {
            // A star shell's sparks all burn out into stardust, so it rains glitter.
            next[idx] = if cell.flags & FLAG_COSMIC != 0 || self.chance(SPARK_LEAVES_STARDUST) {
                Cell::new(Material::Stardust as u8, cell.variant, 120)
            } else {
                Cell::empty()
            };
            return;
        }
        let (x, y) = self.xy(idx);
        // A spark meeting water hisses out into a wisp of steam — fireworks sizzle
        // over a pond instead of raining fire on it.
        if self
            .neighbor_indices(x, y)
            .iter()
            .any(|&nidx| is_water_like(old[nidx].kind) && !is_airborne(old[nidx]))
        {
            next[idx] = Cell::new(Material::Steam as u8, cell.variant, 60);
            return;
        }
        let flying = next[idx];
        // A star shell's sparks fly out longer, so it blooms half as wide again.
        if cell.age < if cell.flags & FLAG_COSMIC != 0 { STAR_SHELL_FLIGHT } else { SHELL_FLIGHT } {
            // Shell expansion: the spark keeps flying along its birth direction.
            let (dx, dy) = SPARK_DIRS[(cell.variant & 7) as usize];
            if !self.try_move(idx, x + dx, y + dy, flying, old, next, true) {
                let (nx, ny) = (x + dx, y + dy);
                if self.in_bounds(nx, ny) {
                    let nidx = self.idx(nx as u32, ny as u32);
                    // Sparks landing on rocket powder light its fuse.
                    if old[nidx].kind == Material::Rocket as u8
                        && old[nidx].energy == 0
                        && next[nidx].kind == Material::Rocket as u8
                    {
                        next[nidx].energy = 220;
                    }
                }
                next[idx].energy = next[idx].energy.saturating_sub(30);
            }
        } else if self.tick_count % 2 == 0 {
            // Droop: spent sparks drift down, wobbling as they fade.
            let side = if self.chance(2) { 1 } else { -1 };
            for (dx, dy) in [(0, 1), (side, 1)] {
                if self.try_move(idx, x + dx, y + dy, flying, old, next, true) {
                    break;
                }
            }
        }
    }

    fn fall_dirs(&self) -> [(i32, i32); 3] {
        if self.tick_count % 2 == 0 {
            [(0, 1), (-1, 1), (1, 1)]
        } else {
            [(0, 1), (1, 1), (-1, 1)]
        }
    }

    fn try_move(
        &self,
        idx: usize,
        nx: i32,
        ny: i32,
        cell: Cell,
        old: &[Cell],
        next: &mut [Cell],
        can_sink_through_gas: bool,
    ) -> bool {
        if !self.in_bounds(nx, ny) {
            return false;
        }
        let moving_cell = next[idx];
        if moving_cell.kind != cell.kind {
            return false;
        }
        let target = self.idx(nx as u32, ny as u32);
        let target_old = old[target];
        let target_next = next[target];
        // Water never deletes water: two cells flowing into the same just-emptied cell would
        // overwrite each other. Mist (MIST_ODDS) is the deliberate sink that bounds a spring
        // instead.
        //
        // Water and moonwater only, because conserving a liquid needs a sink and only those two
        // mist: without one, an oil spring floods a third of the board. Oil and lava have guards of
        // their own below, each with its own sink.
        if is_water_like(moving_cell.kind) && is_water_like(target_next.kind) {
            return false;
        }
        // Nothing that moves deletes lava, or a spreading pour loses most of itself to the clobber
        // and never pools, and water flowing beside a pour eats it
        // (`docs/decisions/0014-lava-is-never-overwritten.md`). Its sink is its own: deep lava
        // cools (`LAVA_DEEP_COOLS`). A meteor's impact can still write fire over lava that moved
        // this tick (`update_meteor`); no mover can.
        if target_next.kind == Material::Lava as u8 {
            return false;
        }
        // Nor a falling rock, or the rocks and sparks of one shower eat each other on the way down
        // (`docs/decisions/0034-meteor-shower.md`). A rock ends where it lands.
        if target_next.kind == Material::Meteor as u8 {
            return false;
        }
        // Nor sand in flight, or the rest of the shower eats what it throws up. It moves only into open air
        // itself (`fly_sand`).
        if target_next.kind == Material::Sand as u8 && target_next.flags & FLAG_THROWN != 0 {
            return false;
        }
        // Nor a splinter of ice, for the same reason (`skate_splinter`).
        if target_next.kind == Material::Ice as u8 && target_next.flags & FLAG_SPLINTER != 0 {
            return false;
        }
        // Nor water a landing threw up (`throw_splash`).
        if is_airborne(target_next) {
            return false;
        }
        // Nor oil oil, or a pour shrinks to a few dots within seconds. Its sink spares a slick:
        // only oil a spring poured fades (`OIL_SPRING_FADES`), and oil a player pours is kept.
        if moving_cell.kind == Material::Oil as u8 && target_next.kind == Material::Oil as u8 {
            return false;
        }
        // A gas never deletes a gas. Unlike water, smoke and steam already have a sink of their own
        // — they expire by age — so no new rule is needed to keep this from filling the tray.
        if is_gas(moving_cell.kind) && is_gas(target_next.kind) {
            return false;
        }
        // Nor does a gas delete water: mist rising through its own stream would overwrite the water
        // that had just flowed into its path. Water only, as above.
        if is_gas(moving_cell.kind) && is_water_like(target_next.kind) {
            return false;
        }
        // And water never deletes a gas that ARRIVED this tick — steam a quench or a boil has just
        // vented into an empty cell, or mist just thrown. Water may still sink through gas that sat
        // there all tick; only the clobber is closed.
        if is_water_like(moving_cell.kind) && is_gas(target_next.kind) && target_old.is_empty() {
            return false;
        }
        // Nor does a mote delete water. Pollen and stardust are kept out of `try_fall` so they
        // float on a pond rather than sinking, which leaves them the plain move: one landing on
        // water that had just flowed into its path would overwrite it. Oil and lava over water are
        // not included (`docs/decisions/0007-water-rebalance.md`).
        if is_mote(moving_cell.kind) && is_water_like(target_next.kind) {
            return false;
        }
        let can_move = target_old.is_empty()
            || target_next.is_empty()
            || (can_sink_through_gas
                && (target_old.kind == Material::Smoke as u8 || target_old.kind == Material::Steam as u8));
        if !can_move {
            return false;
        }
        // Bubbles: a mover sinking into gas that is still in the cell trades places with it, so
        // the gas rises into the space the mover left instead of being deleted. Without this,
        // steam made at the bottom of a pool was eaten by the water sinking into it — about
        // seven cells in ten on a boil — and `water.boils` surfaced on 20 seeds of 32.
        //
        // Only gas hotter than mist bubbles. Mist is thrown INSIDE a moving pool, and letting it
        // bubble filled a spring's lake with pockets of gas, so less water moved, less mist was
        // thrown, and the sink starved: the lake grew from 7.2% of the board to 29.5%, which is
        // the no-sink flood. Mist keeps its old fate and the water budget is unchanged.
        //
        // The displaced gas usually lands in a cell whose `old` kind is the mover, so the gas pass
        // does not move it again this tick. The exception is dry sand's two-cell fall through
        // two stacked gas cells: the second gas lands where the first one started, and the gas
        // pass moves it one extra cell. Both survive, which is the point
        // (`dry_sand_falling_through_two_steam_cells_keeps_both`).
        let bubble = can_sink_through_gas
            && is_gas(target_old.kind)
            && is_gas(target_next.kind)
            && target_next.energy > MIST_ENERGY;
        next[idx] = if bubble { target_next } else { Cell::empty() };
        next[target] = moving_cell;
        true
    }

    /// Whether a liquid at (x, y) has somewhere it could actually MOVE: the cells
    /// `update_liquid` tries — below, the two lower diagonals, one and two cells to either
    /// side. It reads `old` only, as the reaction pass must. Erosion keeps the looser
    /// `water_can_move` (any empty neighbour), which deliberately lets a pond's waterline
    /// wear; anything claiming to need RUNNING water uses this.
    fn liquid_can_flow(&self, x: i32, y: i32, old: &[Cell]) -> bool {
        [(0, 1), (-1, 1), (1, 1), (-1, 0), (1, 0), (-2, 0), (2, 0)]
            .iter()
            .any(|&(dx, dy)| {
                let (nx, ny) = (x + dx, y + dy);
                self.in_bounds(nx, ny) && old[self.idx(nx as u32, ny as u32)].is_empty()
            })
    }

    /// How every GRAIN moves one cell: sand, soil, seed, stone, unlit rocket powder and a
    /// cut stalk. Into air it falls; into a liquid it sinks, trading places with it. And it
    /// never destroys a liquid — the one promise this adds over `try_move`.
    ///
    /// That promise is needed because `try_move` counts a cell as free if it was empty at the START
    /// of the tick, even when water has since moved into it, and overwrites it. That clobber is
    /// load-bearing for reaction output and is deliberately left alone there (see the note in
    /// docs/HARNESS.md). But sinking pushes water up into the path of whatever is still falling, so
    /// on a sand pour into a pond the clobber would delete about half the water. So for grains, a
    /// liquid in the target means sink or wait — never overwrite. Pollen and stardust are not
    /// grains here: pollen floating on a pond is the right picture, and stardust charges the water
    /// it touches rather than sinking in it.
    fn try_fall(&self, idx: usize, nx: i32, ny: i32, cell: Cell, old: &[Cell], next: &mut [Cell]) -> bool {
        if !self.in_bounds(nx, ny) {
            return false;
        }
        if is_free_liquid(next[self.idx(nx as u32, ny as u32)].kind) {
            return self.try_sink(idx, nx, ny, cell, old, next);
        }
        self.try_move(idx, nx, ny, cell, old, next, true)
    }

    /// Settle a grain through a liquid by trading places with it: the grain goes down and the
    /// liquid comes up into the space it left, carrying its own temperature and flags. This is
    /// oil rising through water run the other way. The liquid must be one that sat there all
    /// tick, or one that flowed into an empty cell this tick — never a cell something else has
    /// already turned into a different liquid, or two movers would claim it.
    fn try_sink(&self, idx: usize, nx: i32, ny: i32, cell: Cell, old: &[Cell], next: &mut [Cell]) -> bool {
        if self.tick_count % SINK_EVERY != 0 || !self.in_bounds(nx, ny) {
            return false;
        }
        if next[idx].kind != cell.kind {
            return false;
        }
        let target = self.idx(nx as u32, ny as u32);
        let liquid = next[target].kind;
        if !is_free_liquid(liquid) || (old[target].kind != liquid && !old[target].is_empty()) {
            return false;
        }
        let liquid = next[target];
        next[target] = next[idx];
        next[idx] = liquid;
        true
    }

    /// Emits a vapor cell above the source when that cell is open, returning the
    /// emitted index so callers can stamp extra state (e.g. cosmic pollen).
    fn emit_vapor_from(
        &self,
        source_idx: usize,
        old: &[Cell],
        next: &mut [Cell],
        vapor_kind: u8,
        variant: u8,
        energy: u16,
    ) -> Option<usize> {
        let (x, y) = self.xy(source_idx);
        if y <= 0 {
            return None;
        }
        // Vapour rises, but it needs somewhere to rise INTO. Trying only the cell directly
        // overhead dropped the emission in precisely the scenes that produce it: a flame
        // sitting on top of what it is drying occupies that cell itself. So the byproduct
        // that makes the heat buffer legible was mostly never placed, and drying scored
        // contrast 95 while wet wood venting into open air scored 404 -- the same mechanic,
        // told apart only by whether the steam had room. The two diagonals keep it rising
        // rather than letting vapour appear beside its source. No RNG here, in either
        // engine, so widening the search cannot shift the shared stream.
        for dx in [0, -1, 1] {
            let nx = x + dx;
            if !self.in_bounds(nx, y - 1) {
                continue;
            }
            let above = self.idx(nx as u32, (y - 1) as u32);
            if old[above].is_empty() && next[above].is_empty() {
                next[above] = Cell::new(vapor_kind, variant, energy);
                return Some(above);
            }
        }
        None
    }
}

fn starting_energy(kind: u8) -> u16 {
    match kind {
        x if x == Material::Fire as u8 => 240,
        x if x == Material::Lava as u8 => 255,
        x if x == Material::Smoke as u8 => 90,
        x if x == Material::Steam as u8 => 160,
        x if x == Material::Stardust as u8 => 190,
        x if x == Material::Meteor as u8 => 255,
        x if x == Material::Moonwater as u8 => 120,
        x if x == Material::Pollen as u8 => 150,
        x if x == Material::Seed as u8 => 50,
        x if x == Material::Moss as u8 => 70,
        x if x == Material::Fungus as u8 => 70,
        x if x == Material::Flower as u8 => BLOOM_ENERGY,
        _ => 0,
    }
}

/// Lava in the air touches nothing: its splash would light the garden round the pool.
fn is_hot(cell: Cell) -> bool {
    cell.kind == Material::Fire as u8 || cell.kind == Material::Lava as u8 && !is_airborne(cell) || cell.kind == Material::Meteor as u8
}

/// Whether a cell lies on one of a burnt log's cracks: every third row, offset per band of
/// four columns, so a crack runs a few cells along the grain and jogs. By position, not a roll.
fn ember_crack(x: u32, y: u32) -> bool {
    (y + (x >> 2).wrapping_mul(374_761_393) % 3) % 3 == 0
}

fn ignited_cell(fuel: Cell, energy: u16) -> Cell {
    if fuel.kind == Material::Wood as u8 {
        Cell::new(Material::Ember as u8, fuel.variant, 230)
    } else if fuel.kind == Material::Rocket as u8 {
        // Rocket powder does not burn in place: lighting it starts the fuse
        // (energy > 0 marks a lit grain) and it launches skyward instead.
        Cell::new(Material::Rocket as u8, fuel.variant, 220)
    } else {
        // A sheened slick's flame keeps its sheen whichever neighbour lights it. The oil arm writes
        // cosmic fire itself, but a flame or lava cell processed after it in the same tick would
        // re-light the cell here as plain fire, so the colour would hang on traversal order.
        let mut fire = Cell::new(Material::Fire as u8, fuel.variant, energy);
        if fuel.kind == Material::Oil as u8 {
            fire.flags = fuel.flags & FLAG_COSMIC;
        }
        fire
    }
}

fn is_wellspring_source(kind: u8) -> bool {
    kind == Material::Sand as u8
        || kind == Material::Water as u8
        || kind == Material::Soil as u8
        || kind == Material::Fire as u8
        || kind == Material::Lava as u8
        || kind == Material::Oil as u8
        || kind == Material::Seed as u8
        || kind == Material::Stardust as u8
        || kind == Material::Meteor as u8
        || kind == Material::Moonwater as u8
        || kind == Material::Rocket as u8
}

/// What a mushroom's base stands on: anything solid. Not air, gas, a loose liquid or a mote.
fn holds_mushroom(kind: u8) -> bool {
    kind != Material::Empty as u8 && !is_gas(kind) && !is_free_liquid(kind) && !is_mote(kind)
}

/// Ink still to spread from a cell of moonwater (`MOONWATER_CHARGED`).
fn ink_in(cell: Cell) -> u16 {
    if cell.kind == Material::Moonwater as u8 && cell.flags & FLAG_INK != 0 { cell.energy.saturating_sub(MOONWATER_CHARGED) } else { 0 }
}

fn is_water_like(kind: u8) -> bool {
    kind == Material::Water as u8 || kind == Material::Moonwater as u8
}

/// Water or lava a meteor threw up, still in the air.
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

/// What a splash is dug from under and thrown past: its own water or lava, any that is in the air, the falling rocks
/// and what they burn and scatter.
fn gives_way(cell: Cell, lava: bool) -> bool {
    lies_loose(cell) || is_still(cell, lava) || is_airborne(cell) || cell.kind == Material::Meteor as u8
}

/// The column, out from the strike, that the next cell of a splash is dug from: over each row of the bowl
/// from the middle out, then the row below, and round again.
fn bowl_column(bowl: &[i32], dug: i32) -> i32 {
    let mut left = dug % bowl.iter().map(|reach| 2 * reach + 1).sum::<i32>();
    for &reach in bowl {
        if left <= 2 * reach {
            return if left % 2 == 1 { (left + 1) / 2 } else { -left / 2 };
        }
        left -= 2 * reach + 1;
    }
    0
}

/// What a meteor's gust cannot blow through. Soil, sand and moss are ground, and it rolls over them.
fn stops_gust(kind: u8) -> bool {
    kind == Material::Wall as u8
        || kind == Material::Stone as u8
        || kind == Material::Glass as u8
        || kind == Material::Wood as u8
}

/// A stone a meteor has only just left. See `PEBBLE_AGE`.
fn is_pebble(cell: Cell) -> bool {
    cell.kind == Material::Stone as u8 && cell.age < PEBBLE_AGE
}

/// The flags of ice broken off as a splinter: it is still cosmic if it was, and its cracks are gone.
fn splinter_flags(flags: u16, east: bool) -> u16 {
    (flags & (FLAG_COSMIC | FLAG_SPRING_WATER)) | FLAG_SPLINTER | if east { FLAG_DRIFT_EAST } else { 0 }
}

/// What does not shelter the sand it lies on, or hangs over, from a landing. A rock still falling does: it is
/// about to dig there itself.
fn lies_loose(cell: Cell) -> bool {
    cell.is_empty()
        || is_gas(cell.kind)
        || is_mote(cell.kind)
        || is_pebble(cell)
        || cell.kind == Material::Fire as u8
        || cell.kind == Material::Spark as u8
}

/// Pollen and stardust: light enough to float on a pond, so they move with `try_move`
/// rather than sinking through liquid with `try_fall`.
fn is_mote(kind: u8) -> bool {
    kind == Material::Pollen as u8 || kind == Material::Stardust as u8
}

/// What a climbing rocket grain shoves aside rather than bursting under (`try_thrust`): its
/// own powder, lit or not, the flame that lit it, and the exhaust of the grain ahead.
fn is_rocket_charge(kind: u8) -> bool {
    kind == Material::Rocket as u8
        || kind == Material::Fire as u8
        || kind == Material::Stardust as u8
        || kind == Material::Spark as u8
        || kind == Material::Smoke as u8
}

fn is_gas(kind: u8) -> bool {
    kind == Material::Smoke as u8 || kind == Material::Steam as u8
}

/// A flower, or a petal of one, past its time and out of budget.
fn is_spent(cell: Cell) -> bool {
    cell.age > PETAL_SHED_AGE && cell.energy < POLLEN_RESERVE
}

/// A dried petal of this flower's seed head.
fn is_husk(cell: Cell, variant: u8) -> bool {
    cell.kind == Material::Flower as u8
        && cell.variant == variant
        && cell.flags & (FLAG_ROOTED | FLAG_HUSK) == FLAG_HUSK
}

/// Water, moonwater and oil: the liquids a grain sinks through, and never overwrites. Lava
/// is left out on purpose — everything that touches lava reacts with it, and nothing should
/// quietly sink into a pool that is meant to burn it.
fn is_free_liquid(kind: u8) -> bool {
    is_water_like(kind) || kind == Material::Oil as u8
}

fn is_absorbent(kind: u8) -> bool {
    kind == Material::Wall as u8
        || kind == Material::Sand as u8
        || kind == Material::Wood as u8
        || kind == Material::Stone as u8
        || kind == Material::Glass as u8
}

fn is_hydratable(kind: u8) -> bool {
    kind == Material::Wall as u8
        || kind == Material::Sand as u8
        || kind == Material::Soil as u8
        || kind == Material::Wood as u8
        || kind == Material::Stone as u8
        || kind == Material::Moss as u8
        || kind == Material::Seed as u8
        || kind == Material::Fungus as u8
        || kind == Material::Flower as u8
}

fn is_sootable(kind: u8) -> bool {
    kind == Material::Wall as u8 || kind == Material::Stone as u8 || kind == Material::Wood as u8
}

fn is_freezable(kind: u8) -> bool {
    kind == Material::Wall as u8
        || kind == Material::Sand as u8
        || kind == Material::Soil as u8
        || kind == Material::Stone as u8
        || kind == Material::Wood as u8
        || kind == Material::Seed as u8
        || kind == Material::Stem as u8
        || kind == Material::Moss as u8
        || kind == Material::Fungus as u8
        || kind == Material::Flower as u8
        || kind == Material::Oil as u8
}

fn is_scorchable(kind: u8) -> bool {
    kind == Material::Wall as u8
        || kind == Material::Sand as u8
        || kind == Material::Soil as u8
        || kind == Material::Stone as u8
        || kind == Material::Wood as u8
        || kind == Material::Seed as u8
        || kind == Material::Stem as u8
        || kind == Material::Moss as u8
        || kind == Material::Fungus as u8
        || kind == Material::Flower as u8
}

fn thawed_flags(kind: u8, flags: u16) -> u16 {
    let residue = if is_hydratable(kind) { FLAG_WET } else { 0 };
    (flags & !FLAG_FROZEN) | residue
}

fn heat_softens_cell(next: &mut [Cell], idx: usize, other: Cell, heat: u16) -> bool {
    if other.kind == Material::Ice as u8 {
        next[idx] = Cell::new(Material::Water as u8, other.variant, heat.max(40));
        next[idx].flags = other.flags & FLAG_SPRING_WATER;
        return true;
    }
    if !is_freezable(other.kind) && !is_scorchable(other.kind) {
        return false;
    }
    if other.flags & FLAG_FROZEN != 0 {
        // Two hot rounds should crack a frost-stressed wall: lava's heat 72 crumbles
        // it in two, and fire (heat 42) in three, once the melt heat has accumulated.
        if other.kind == Material::Wall as u8 && next[idx].energy as u32 + heat as u32 > 150 {
            next[idx] = Cell::new(Material::Stone as u8, other.variant, 40);
            return true;
        }
        next[idx].flags = thawed_flags(other.kind, next[idx].flags);
        next[idx].energy = next[idx].energy.saturating_add(heat).min(255);
        return true;
    }
    if is_scorchable(other.kind) && other.flags & FLAG_WET != 0 {
        next[idx].flags = (next[idx].flags & !FLAG_WET) | FLAG_SCORCHED;
        next[idx].energy = next[idx].energy.saturating_sub(heat);
        return true;
    }
    false
}

fn is_flammable(kind: u8) -> bool {
    kind == Material::Wood as u8
        || kind == Material::Moss as u8
        || kind == Material::Seed as u8
        || kind == Material::Stem as u8
        || kind == Material::Fungus as u8
        || kind == Material::Flower as u8
        || kind == Material::Oil as u8
        || kind == Material::Rocket as u8
}

/// Growth may push up through standing water as well as through open air. A watered
/// garden pools, and requiring bare air meant a bed only ever sprouted around the pond's
/// dry margins while its whole middle stayed bare — which is what a player who waters
/// generously actually sees.
fn petal_site_free(cell: Cell) -> bool {
    cell.is_empty() || cell.kind == Material::Pollen as u8
}

/// What a moss spore crosses (`SPORE_JUMPS`): open air, gas or water, never a wall or rock.
fn is_spore_gap(kind: u8) -> bool {
    kind == Material::Empty as u8 || is_gas(kind) || is_water_like(kind)
}

/// What a gliding seed rolls along rather than landing on: the plant that set it.
fn is_plant(kind: u8) -> bool {
    kind == Material::Flower as u8 || kind == Material::Stem as u8
}

fn is_growable(kind: u8) -> bool {
    kind == Material::Empty as u8
        || kind == Material::Water as u8
        || kind == Material::Moonwater as u8
}

fn burn_chance(kind: u8) -> u32 {
    match kind {
        x if x == Material::Oil as u8 => 2,
        x if x == Material::Rocket as u8 => 3,
        x if x == Material::Fungus as u8 => 5,
        x if x == Material::Flower as u8 => 5,
        x if x == Material::Moss as u8 => 7,
        x if x == Material::Seed as u8 => 8,
        _ => 10,
    }
}

#[cfg(test)]
mod tests;
