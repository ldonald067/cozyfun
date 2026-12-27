R="app/src/rendering/shapeLanguage.ts"; s=open(R).read()
def sub(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:100]); s=s.replace(a,b)
import re
print(re.findall(r'import \{[^}]*BIG_SPLASH[^}]*\}',s))
s=re.sub(r'(import \{[^}]*BIG_SPLASH)',r'\1, LAVA_LUMP',s,count=1)
sub("""function lavaColor({ energy, time, cells, width, height, x, y }: ShapeContext) {
  const edge""","""// Mirrored from the sim: the parts of a lava splash, in the order of the marks they carry. How hot each sets off
// and how much of that it loses a tick: the four columns of the crown, the six blobs, the big blob and its neck.
const MOLTEN_PARTS: readonly (readonly [number, number])[] = [
  [0.88, 0.0065], [0.81, 0.0065], [0.74, 0.0065], [0.67, 0.0065],
  [0.97, 0.0105], [0.97, 0.0105], [0.97, 0.0105], [0.97, 0.0105], [0.97, 0.0105], [0.97, 0.0105],
  [0.95, 0.0055], [0.84, 0.0065], [0.77, 0.0065], [0.7, 0.0065]
];
const FIRST_BLOB = 4;

/** Lava in the air glows by how long it has been up, and a blob is brightest at its heart. */
function moltenColor({ variant, age, cells, width, height, x, y }: ShapeContext): Rgb {
  const part = Math.floor(age / (SPRAY_ROWS * SPRAY_TICKS));
  const [hot, cools] = MOLTEN_PARTS[part] ?? MOLTEN_PARTS[0];
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Lava);
  const open = Number(edge.top) + Number(edge.bottom) + Number(edge.left) + Number(edge.right);
  const rim = part >= FIRST_BLOB ? Math.min(2, open) * 0.06 : 0;
  // Its underside darkens first.
  const under = edge.bottom && !edge.top ? 0.1 : 0;
  return heatColor(Math.max(0.2, hot - (age % SPRAY_TICKS) * cools) - rim - under - ((variant & 3) === 0 ? 0.05 : 0));
}

function lavaColor(context: ShapeContext) {
  const { energy, age, flags, variant, time, cells, width, height, x, y } = context;
  if (flags & AIRBORNE) return moltenColor(context);
  // A blob that has come down skins over, darkest last at its heart, and then melts in.
  if (flags & LAVA_LUMP) return heatColor(Math.max(0.16, 0.8 - age * 0.009 - (variant & 3) * 0.03));
  const edge""")
open(R,"w").write(s)
