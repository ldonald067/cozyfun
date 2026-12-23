// Scratch: what the dust is judged on. 150x84. yard: one shower, then two small dabs. ground: one small dab on each kind of ground.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  return {
    bare: { warm: 0, build() {}, act: (p, t) => { if (t === 5) p(75, 40, 4, M.Meteor, 60); } },
    yard: { warm: 30, build: (p) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Sand, 0, 149, 70, 79); block(p, M.Soil, 0, 56, 66, 79); for (let i = 0; i < 6; i++) block(p, M.Soil, 6 + i * 3, 40 - i * 3, 65 - i, 65 - i); block(p, M.Stone, 108, 136, 58, 79); }, act: (p, t) => { if (t === 4) p(78, 12, 4, M.Meteor, 55); if (t === 96) p(24, 12, 1, M.Meteor, 100); if (t === 120) p(122, 12, 1, M.Meteor, 100); } },
    ground: { warm: 10, build: (p) => { block(p, M.Wall, 0, 149, 80, 83); [M.Soil, M.Sand, M.Stone, M.Moss, M.Ice].forEach((m, k) => { block(p, M.Wall, k * 30, k * 30 + 1, 60, 79); block(p, m, k * 30 + 2, k * 30 + 29, 70, 79); }); }, act: (p, t) => { if (t % 14 === 4 && t < 74) p(15 + Math.floor(t / 14) * 30, 34, 1, M.Meteor, 100); } }
  }; };
