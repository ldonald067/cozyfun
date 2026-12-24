// Scratch: what a landing on sand is judged on. 150x84. dab: a small dab of meteors on a flat sand bed, then a second on the same spot. shower: a big dab. dune: a small dab on a heaped dune.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  const bed = (p) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Sand, 0, 149, 62, 79); };
  return {
    dab: { warm: 40, build: bed, act: (p, t) => { if (t === 6) p(74, 14, 1, M.Meteor, 100); } },
    shower: { warm: 40, build: bed, act: (p, t) => { if (t === 6) p(74, 10, 4, M.Meteor, 55); } },
    dune: { warm: 120, build: (p) => { bed(p); for (let y = 36; y < 62; y++) block(p, M.Sand, 74 - (y - 36) * 1, 74 + (y - 36) * 1, y, y); }, act: (p, t) => { if (t === 6) p(92, 10, 1, M.Meteor, 100); } }
  }; };
