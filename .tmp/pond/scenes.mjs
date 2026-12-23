// Scratch: what the pond is judged on. 150x84. pond: one brush dab, then a pinch. shower: meteors shed stardust over it. shallow: a puddle four deep.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  const basin = (p, top) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Soil, 0, 15, 40, 79); block(p, M.Soil, 134, 149, 40, 79); block(p, M.Wall, 16, 17, 40, 79); block(p, M.Wall, 132, 133, 40, 79); for (let i = 0; i < 9; i++) block(p, M.Stone, 92 - (i >> 1), 112 + (i >> 2), 71 + i, 71 + i); block(p, M.Water, 19, 130, top + 1, 70); };
  return {
    pond: { warm: 80, build: (p) => basin(p, 42), act: (p, t) => { if (t === 4) p(58, 14, 4, M.Stardust, 60); if (t === 150) p(112, 22, 1, M.Stardust, 100); } },
    shower: { warm: 80, build: (p) => basin(p, 42), act: (p, t) => { if (t === 4) p(75, 8, 4, M.Meteor, 55); } },
    shallow: { warm: 80, build: (p) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Wall, 0, 3, 60, 79); block(p, M.Wall, 146, 149, 60, 79); block(p, M.Sand, 4, 145, 72, 79); block(p, M.Water, 6, 143, 68, 71); }, act: (p, t) => { if (t === 4) p(75, 36, 4, M.Stardust, 60); } }
  }; };
