# Scratch (2026-12-15): the six mushroom designs -> growth tables for sim/src/lib.rs and app/src/engine.ts.
# The art must match MUSHROOM_ART in app/src/rendering/shapeLanguage.ts (renderer:probe holds them together).
# Offsets are from the base (the stalk's bottom cell, centre of the bottom row), dy negative upward,
# in breadth-first order from the base (up, left, right, down), so every cell opens touching one already open.
# python3 .tmp/mushrooms/gen.py -> prints the Rust and TS tables
ART = [
  ("fly agaric", ["....CCC....", "..CCSLLCC..", ".CCLLCCSCC.", "CSCCCCCCSCD", "CCCCSCCCCDD", ".UUGUUUGUU.", "....TTt....", "...RRRRR...", "....TTt....", "...TTTtt..."]),
  ("penny bun", ["..LLCCC..", ".LLLCCCD.", "LLCCCCCDD", "CCCCCCDDD", ".UUUUUUU.", "..TTTTt..", "..TTTTt..", ".TTTTTtt."]),
  ("inky cap", ["..LLC..", ".LLCCD.", ".LCCCD.", "LLCCCDD", "LCCCCDD", "GDGDGDG", "K.KTK.K", "K.TTt.K", "..TTt.."]),
  ("lilac parasol", ["....LLC....", "..CLLLCCC..", ".CGCLCCGCD.", "CGCCGCGCCGD", "UUUUUUUUUUU", ".....T.....", ".....T.....", ".....Tt....", "....TTTt..."]),
  ("chanterelle", ["CL.....LC", "CLLCCCLLC", ".CLLLLLD.", "..GCGCG..", "...GCG...", "...CGC...", "...TTt...", "...TTt..."]),
  ("blue cone", ["....L....", "...LLC...", "..LLCCD..", ".LLCCCDD.", "LLCCCCDDD", ".UUUUUUU.", "....T....", "....T....", "....T...."]),
]
from collections import deque
rs, ts, heights = [], [], []
for name, rows in ART:
    h, w = len(rows), len(rows[0])
    assert all(len(r) == w for r in rows), name
    bx, by = w // 2, h - 1
    assert rows[by][bx] in "Tt", (name, rows[by][bx])
    cells = {(x - bx, y - by) for y, r in enumerate(rows) for x, c in enumerate(r) if c != "."}
    order, seen, q = [], {(0, 0)}, deque([(0, 0)])
    while q:
        cx, cy = q.popleft()
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            n = (cx + dx, cy + dy)
            if n in cells and n not in seen:
                seen.add(n); order.append(n); q.append(n)
    assert len(order) == len(cells) - 1, (name, "unreachable", cells - seen)
    pairs = ", ".join(f"({x}, {y})" for x, y in order)
    rs.append(f"    // {name}, {len(order) + 1} cells\n    &[{pairs}],")
    ts.append(f"  // {name}, {len(order) + 1} cells\n  [{', '.join(f'[{x}, {y}]' for x, y in order)}],")
    heights.append(h - 1)
print("RUST")
print(f"const MUSHROOM_SHAPES: [&[(i32, i32)]; {len(ART)}] = [\n" + "\n".join(rs) + "\n];")
print(f"const MUSHROOM_HEADROOM: [i32; {len(ART)}] = {heights};")
print("TS")
print("export const MUSHROOM_SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [\n" + "\n".join(ts) + "\n];")
print(f"const MUSHROOM_HEADROOM = {heights};")
