// The "redmean" weighted RGB distance. Every visual gate measures "how different do these look"
// in this one unit, so it has one definition. The renderer's own copy, for its ring contrast,
// is `redmean` in app/src/rendering/shapeLanguage.ts.
export function redmeanDistance([r1, g1, b1], [r2, g2, b2]) {
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}
