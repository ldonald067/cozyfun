# 0023. Sound stays as retuned

- **Date:** 2026-10-29
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Sound** (2026-10-29): the 2026-10-28 retune is fine as it stands. `npm run audio:levels`
holds its bands: the mix at -25 to -28 dBFS RMS at default sliders, a room's own beds 10-18
dB under the featured one, each cue group within 6 dB and 0-7 dB under the rain bed. Desk
Radio replaces the native beds once its player is up; rain under the radio would be
`setDeskRadioOn` in `controller.ts`.
