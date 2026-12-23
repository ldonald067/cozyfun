# 0038. Stardust's violet sinks through a pond like ink

- **Date:** 2026-12-23
- **Decided by:** the owner, from three moving mocks beside the game as it was, then asking for more violet than the first build gave
- **Status:** accepted; adds to the water of [0026](0026-water-moves.md)

## Decision

Water that stardust turns to moonwater holds ink, and the ink sinks from there in curling wisps that slow,
pool and stop. A dab of dust turns about 380 cells of a 3,300-cell pond in ten seconds, where it used to turn
the top row or two. It is a sim rule, `sink_ink`, in both engines.

- **Ink is energy above `MOONWATER_CHARGED` in a cell marked `FLAG_INK`,** so a cell needs no new byte and an old
  save opens with none. The mark is needed: moonwater that wears into a rock can be left at 255 energy, and
  without it a stone pond of painted moonwater let wisps go from nowhere.
- **Every cell it turns costs one ink, and ink comes out of the grain's own energy.** Dust never expires, and a
  grain can float on a pond for ever. In the mock it made new wisps the whole time.
- **Moonwater a player paints never spreads.** Neither does violet that has spent its ink.
- **Wisps start three columns apart, and which columns moves on every few seconds.** A wisp under every grain
  sank as one solid block, and a fixed column would start every dab's wisps in the same places. The spacing is
  what sets how much violet a dab gives, because a grain gives nothing more once the water round it is violet.
- **Wisps start with very different amounts of ink,** so they end at different depths and a dab has a ragged lower
  edge.
- **Violet does not turn blue again.** That was already so. Enough dust turns a whole pond.
- **Blue water counts the violet above it as depth.** Without that each wisp stood over a pale streak.

## Context, measurements and what was dropped

- **A round bloom** (mock A). It read as a pale cloud, nearly white where it was thickest.
- **A ring of light running outward** (mock C). It looked like sonar, and left little behind.
- **Wisps seven columns apart**, the first build. A dab turned about 245 cells, against about 350 in the mock the
  owner picked, and they asked for more.
- **Wisps three apart and nearly equal in ink.** The most violet, about 450 cells, but in some ponds it sank as a
  slab with a flat bottom.

Measured against the released game:

| | before | with ink |
|---|---|---|
| Violet cells five minutes after one dab, three ponds | 57 to 112 | 338 to 567 |
| Flowers after 2.5 minutes, seeds on a pond's bed (median of 8) | 431, 11 starry | 444, 10 starry |
| Flowers after 2.5 minutes, plants on a pond's banks | 309, 26 starry | 361, 27 starry |
| Starry cells on a boulder at the bottom of a pond | 0 | 20 |

The flower counts range over 200 between seeds, so those differences are within chance. Lava, meteors and oil
meeting a violet pond come out as they did, a spring on the pond's bed goes on pouring what it knew, and the 14
interactions of moonwater, stardust, springs and fairy rings that were replayed pass on 32 seeds of 32, as before.

A spring held under ice learns the next source to touch it, so ink might have taught one moonwater. It did not
in eight ponds tried.
