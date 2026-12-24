// Scratch: what the shaking is judged on. 150x84. path: two flower beds with a stone path between, a small dab of meteors on it. shower: a big dab over one long bed.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  const bed = (p, xs) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Soil, 0, 149, 70, 79); for (const x of xs) p(x, 69, 0, M.Seed); };
  // A few drops on each seed, as a player waters a row: a flooded bed stands in water for minutes.
  const water = (p, xs) => { for (const x of xs) p(x, 64, 1, M.Water, 60); }, sides = [16, 30, 44, 57, 93, 106, 120, 134], row = [8, 20, 32, 44, 56, 68, 80, 92, 104, 116, 128, 140];
  return {
    path: { warm: 1500, xs: sides, build: (p) => { bed(p, sides); block(p, M.Stone, 65, 85, 70, 73); }, grow: (p, t) => { if (t === 20 || t === 200) water(p, sides); }, act: (p, t) => { if (t === 6) p(75, 8, 1, M.Meteor, 100); if (t === 130) p(75, 8, 1, M.Meteor, 100); } },
    shower: { warm: 1500, xs: row, build: (p) => bed(p, row), grow: (p, t) => { if (t === 20 || t === 200) water(p, row); }, act: (p, t) => { if (t === 6) p(74, 8, 4, M.Meteor, 55); } }
  }; };
