# 0035. Light lands on things, fades, and stops at walls

- **Date:** 2026-12-22
- **Decided by:** the owner, from three moving mocks beside the game as it was
- **Status:** accepted; adds to the glow haze and to contact light, and replaces neither

## Decision

What burns lights the surfaces round it. The light crosses open air, water, ice and glass, fades with
distance, sinks a few cells into a solid and does not come out the far side, so a wall casts a shadow. It
is worked out by `rendering/castLight.ts` from the cells alone, laid on the base canvas, and moves nothing.

- **Lights:** fire, lava, meteors, lit rockets, sparks, embers by their heat, fresh glass as it cools,
  stardust and an attuned spring a little, moonwater less still. Flowers, pollen, etched stone and starlit
  moss stay night lights: they keep their haze and light nothing.
- **Open air** stays the night showing through.
- **What burns** is not lit, and neither is moonwater by its own light.
- **Water** shows it as glints that drift near the top, on a body that stays blue.
- **Plants, wood, ice, smoke and steam** take part of it, because in full firelight they stopped being
  themselves.

## Context, measurements and what was dropped

The haze never landed. A fire beside a block of stone moved its face by 7 redmean at one cell, 3 at three
and nothing past five, where an eye needs about 45. Now a campfire moves a floor by 136 at 10 to 14 cells,
73 at 24 to 30, 7 at 60 to 70, and 4 at 24 to 30 behind a wall.

- **A soft glow through walls** (mock A). Richest beside the fire, but short, with no shadows, and it
  barely reached the pond.
- **The same light in flat steps** (mock C). The most pixel-art of the three, but its far band drops away,
  so it was the faintest.
- **The haze colours as light.** Stone went pink: only its red rose. Lights have paler hues of their own.
- **Each flame on its own.** Then a lone spark lights a yard as well as a bonfire does, or neither does.
  What burns within three cells is added up and levels off. Lit stone holds still either way: it moves
  1.4 a tick beside a fire whose flames come and go.
- **Faint orange laid on water.** It turned the pond to mud. Weak light makes fewer glints instead.
- **Full light on everything.** At ten cells from lava, ice went beige, moss mustard, smoke the brown of
  soil, and steam the orange of a flame, and a log looked like the coal beside it.

It costs 0.3 to 0.9 ms on an average frame of a 220x140 board (Node on the owner's Mac; the frame is 2 to
10 ms), and up to 2.7 ms on the one frame in three that follows a tick.
