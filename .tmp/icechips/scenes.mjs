// Scratch: what a landing on ice is judged on. 150x84. dab: a small dab on a flat sheet. shower: the default brush on it. pond: a sheet of ice over a pond, where a hole matters. shelf: ice with a drop at the right.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  const small = (p, t) => { if (t === 6) p(74, 14, 1, M.Meteor, 100); }, big = (p, t) => { if (t === 6) p(74, 10, 4, M.Meteor, 55); };
  const sheet = (p) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Ice, 0, 149, 62, 78); };
  return {
    dab: { warm: 40, build: sheet, act: small },
    // As a player paints it: one pass of the brush, on a floor; then a second shower into the first one's mess.
    thin: { warm: 40, build: (p) => { block(p, M.Wall, 0, 149, 72, 83); for (let x = 2; x < 148; x += 3) p(x, 67, 4, M.Ice, 100); }, act: (p, t) => { if (t === 6) p(74, 10, 4, M.Meteor, 55); if (t === 230) p(50, 10, 4, M.Meteor, 55); } },
    shower: { warm: 40, build: sheet, act: big },
    pond: { warm: 60, build: (p) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Wall, 0, 3, 56, 80); block(p, M.Wall, 146, 149, 56, 80); block(p, M.Water, 6, 143, 66, 78); block(p, M.Ice, 6, 143, 61, 64); }, act: small },
    shelf: { warm: 40, build: (p) => { block(p, M.Wall, 0, 149, 80, 83); block(p, M.Ice, 0, 96, 50, 66); }, act: small }
  }; };
