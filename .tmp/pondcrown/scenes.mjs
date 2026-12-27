// Scratch: what a landing in a pond is judged on. 150x84. dab: a small dab in the middle of a wide pond between soil banks. shower: the default brush in it. small: a garden pond a third as wide. puddle: water three deep. bank: a rock by the shore, with flowers' ground beside it.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  const small = (p, t) => { if (t === 6) p(74, 14, 1, M.Meteor, 100); }, big = (p, t) => { if (t === 6) p(74, 10, 4, M.Meteor, 55); };
  const pond = (x0, x1, deep) => (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Soil, 0, x0 - 1, 59, 80); block(p, M.Soil, x1 + 1, 149, 59, 80); if (62 + deep <= 80) block(p, M.Soil, x0, x1, 62 + deep, 80); block(p, M.Water, x0, x1, 62, 61 + deep); };
  return {
    dab: { warm: 160, build: pond(22, 127, 19), act: small },
    shower: { warm: 160, build: pond(22, 127, 19), act: big },
    small: { warm: 160, build: pond(56, 92, 10), act: small },
    puddle: { warm: 160, build: pond(40, 108, 3), act: small },
    violet: { warm: 160, build: (p) => { pond(22, 127, 19)(p); block(p, M.Moonwater, 58, 90, 62, 70); }, act: small },
    odd: { warm: 60, build: (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Wall, 10, 12, 60, 80); block(p, M.Wall, 20, 22, 60, 80); block(p, M.Water, 13, 19, 64, 80); block(p, M.Wall, 60, 62, 50, 80); block(p, M.Wall, 98, 100, 50, 80); block(p, M.Water, 63, 97, 62, 80); block(p, M.Wood, 74, 97, 52, 53); block(p, M.Wall, 128, 149, 58, 80); block(p, M.Water, 134, 143, 50, 57); }, act: (p, t) => { if (t === 6) { p(16, 14, 1, M.Meteor); p(68, 14, 1, M.Meteor); p(138, 10, 1, M.Meteor); } } },
    tank: { warm: 60, build: (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Wall, 18, 21, 50, 80); block(p, M.Wall, 128, 131, 50, 80); block(p, M.Water, 22, 127, 62, 80); }, act: small },
    tankbig: { warm: 60, build: (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Wall, 18, 21, 50, 80); block(p, M.Wall, 128, 131, 50, 80); block(p, M.Water, 22, 127, 62, 80); }, act: big },
    bank: { warm: 160, build: pond(68, 149, 19), act: small }
  }; };
