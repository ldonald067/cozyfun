// Scratch: what a landing in lava is judged on. 150x84. dab: a small meteor in the middle of a wide pool between stone banks. shower: the default brush in it. small: a pool a third as wide. shallow: lava three deep. garden: a pool with soil, flowers and wood by it.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  const small = (p, t) => { if (t === 6) p(74, 14, 1, M.Meteor, 100); }, big = (p, t) => { if (t === 6) p(74, 10, 4, M.Meteor, 55); };
  const pool = (x0, x1, deep, bank = M.Stone) => (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, bank, 0, x0 - 1, 59, 80); block(p, bank, x1 + 1, 149, 59, 80); if (62 + deep <= 80) block(p, bank, x0, x1, 62 + deep, 80); for (let y = 63; y <= 60 + deep; y += 1) for (let x = x0 + 1; x < x1; x += 2) p(x, y, 1, M.Lava, 100); };
  const ground = (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Stone, 0, 149, 63, 80); block(p, M.Moss, 6, 30, 60, 62); block(p, M.Wood, 118, 140, 58, 62); };
  return {
    dab: { warm: 60, build: pool(22, 127, 19), act: small },
    shower: { warm: 60, build: pool(22, 127, 19), act: big },
    small: { warm: 60, build: pool(56, 92, 10), act: small },
    walled: { warm: 60, build: pool(56, 92, 10, M.Wall), act: small },
    walledbig: { warm: 60, build: pool(56, 92, 10, M.Wall), act: big },
    cup: { warm: 60, build: pool(68, 80, 10, M.Wall), act: small },
    shallow: { warm: 60, build: pool(40, 108, 3), act: small },
    shallowbig: { warm: 60, build: pool(40, 108, 3), act: big },
    smallbig: { warm: 60, build: pool(56, 92, 10), act: big },
    pour1: { warm: 200, build: ground, act: (p, t) => { if (t === -190) p(74, 40, 4, M.Lava); big(p, t); } },
    pour1s: { warm: 200, build: ground, act: (p, t) => { if (t === -190) p(74, 40, 4, M.Lava); small(p, t); } },
    pour3: { warm: 200, build: ground, act: (p, t) => { if ([-190, -170, -150].includes(t)) p(74, 40, 4, M.Lava); small(p, t); } },
    bank: { warm: 60, build: pool(68, 149, 19), act: small },
    garden: { warm: 60, build: (p) => { pool(56, 100, 12, M.Soil)(p); block(p, M.Wood, 104, 124, 55, 58); block(p, M.Moss, 20, 50, 57, 58); block(p, M.Sand, 128, 148, 54, 58); }, act: big }
  }; };
