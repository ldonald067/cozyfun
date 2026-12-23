// Scratch: the three scenes the crust is judged on. Each: warm ticks, a build, and what is painted at tick t. 150x84.
export const W = 150, H = 84;
export const scenes = (M) => { const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  return {
    pond: { warm: 160, build: (p) => { block(p, M.Wall, 8, 141, 79, 83); block(p, M.Wall, 8, 11, 44, 78); block(p, M.Wall, 138, 141, 44, 78); block(p, M.Water, 12, 137, 54, 78); block(p, M.Stone, 100, 137, 50, 78); block(p, M.Stone, 112, 137, 38, 49); }, act: (p, t) => { if (t >= 6 && t < 50) p(52, 24, 4, M.Lava, 55); if (t >= 110 && t < 135) p(80, 24, 3, M.Lava, 55); } },
    lake: { warm: 160, build: (p) => { block(p, M.Wall, 8, 141, 79, 83); block(p, M.Wall, 8, 11, 44, 78); block(p, M.Wall, 138, 141, 44, 78); block(p, M.Lava, 12, 137, 62, 78); block(p, M.Stone, 12, 34, 50, 61); }, act: (p, t) => { if (t >= 6 && t < 50) p(70, 20, 4, M.Water, 55); if (t >= 100 && t < 130) p(110, 20, 3, M.Water, 55); } },
    mound: { warm: 150, build: (p) => { block(p, M.Wall, 4, 145, 79, 83); block(p, M.Stone, 4, 26, 62, 78); block(p, M.Wall, 142, 145, 60, 78); for (let i = 0; i < 9; i++) block(p, M.Lava, 58 - i * 2, 92 + i * 2, 62 + i * 2, 63 + i * 2); }, act: (p, t) => { if (t >= 10 && t < 70 && t % 2 === 0) p(75, 16, 4, M.Water, 55); } },
  }; };
