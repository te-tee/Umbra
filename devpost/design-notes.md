# Design notes (updated after each play-test)

## 2026-12-05 — M4 proof + loop (preview play-test)

- **Debrief card hid inside the table.** It was placed 1 m straight ahead, but the nurse's spot is only ~57 cm from the table edge. Fix: the card steps closer (100 → 50 cm) until it is clear of the room's footprint, and scales with distance so its angular size stays the same.
- **Text sizing.** World-space Text at size 30 × scale 6 was ~2× too wide for the card; scale 2.2 was too small. Settled on scale 4.5 with the biggest-cost line split in two.
- **Standing still turned the trail white.** Overlapping additive dots summed to white and lost the dose colour. Fix: samples closer than one dot merge into one dot that keeps the hottest level.
- **Ratio wording.** "Retry: 0.4× your first dose" (lower = better); one significant figure below 1× so small ratios never read "0.0×".
- **Two runs read clearly from above:** magenta dots along the table edge on the first try, cooler amber dots further back on the retry; "Retry: 0.2× your first dose".
- **Card still hidden when standing at the table** (Phyo's play-test): room geometry drew over the card. Fix: card, text and button use their own materials with depth test off and renderOrder 100+, so they always draw over the room.
- **Steps too short** (Phyo's play-test): with 6 s beams, by the time you look down at your ring the beam is over. Lengthened to Fluoro 12 s, LAO cine 10 s, RAO cine 10 s (~35 s per run).
- Open for M5: the card is a plain mesh + Text (UIKit card + Sources button next); trail dots could be joined into a line.
