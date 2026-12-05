# Design notes (updated after each play-test)

## 2026-12-05 — M6 hand story + shadow edge (agent preview walk-through)

- **The debrief never mentioned the hand.** It now says how long you held it while the beam was on, and how much of that was in the shadow; the biggest-cost % now says "of your dose".
- **The shadow was patchy in the glow.** A thin cool-white edge traces it, only while the beam is on.
- **A taller card pushed the teaching label out of view.** Kept the old card size and tightened the rows.
- LEAF 15/15 pass. Unproven on real glasses: edge brightness, seven lines of card text.

## 2026-12-05 — M5 shield and hand (Phyo's idea)

- **Clear window might read as "no shield".** The window now has a blue-green lead-glass tint, three diagonal glints and a "Lead glass" label under the sill; the hand stays visible through it.
- **Taking the hand:** pinch still takes it at once; staying in the floor spot for 1.5 s also takes it, with an inner ring that fills. Stepping out lets go and resets the count. LEAF 13/13 pass.

## 2026-12-05 — M5 follow-up (Phyo's play-test)

- **Patient's hand looked detached.** The arm now runs shoulder → elbow → wrist into the interactive hand; the hand and its floor spot moved from near the head to x = -20.
- **Card buttons** had two mismatched outlines. Now one filled capsule: Retry bright, Sources darker, both light up on hover.
- **LAO: couldn't hold the hand from behind the shield.** The shield hid the hand and its grab box caught the pinch. Now: lead lower panel (to ~98 cm) with a clear window above; only the panel and top rail are grabbable. LEAF m5_hand_behind_shield proves shadow + pinch ray reaches the hand.

## 2026-12-05 — M5 look + trust (agent preview walk-through)

- **White text vanished over the room.** Additive cards let the bright C-arm and table wash out the text. Fix: cards and the teaching label use a blue-grey alpha-blended panel.
- **Card titles sat above the view.** Cards now centre 16 cm below eye level.
- **Teaching label and card collided.** While a card is open the label sits just under it.
- **Isodose lines:** thin 2× and 4× rings read clearly on top of the glow; levels explained on the sources card.
- **Room:** grey boxes replaced by smooth shaded stand-ins (table, draped patient, cardiologist, curved C-arm, faint glass shields). Generated models still to try.
- Feel unproven: panel translucency and label height on real glasses.

## 2026-12-05 — M4 proof + loop (preview play-test)

- **Debrief card hid inside the table.** It was placed 1 m straight ahead, but the nurse's spot is only ~57 cm from the table edge. Fix: the card steps closer (100 → 50 cm) until it is clear of the room's footprint, and scales with distance so its angular size stays the same.
- **Text sizing.** World-space Text at size 30 × scale 6 was ~2× too wide for the card; scale 2.2 was too small. Settled on scale 4.5 with the biggest-cost line split in two.
- **Standing still turned the trail white.** Overlapping additive dots summed to white and lost the dose colour. Fix: samples closer than one dot merge into one dot that keeps the hottest level.
- **Ratio wording.** "Retry: 0.4× your first dose" (lower = better); one significant figure below 1× so small ratios never read "0.0×".
- **Two runs read clearly from above:** magenta dots along the table edge on the first try, cooler amber dots further back on the retry; "Retry: 0.2× your first dose".
- **Card still hidden when standing at the table** (Phyo's play-test): room geometry drew over the card. Fix: card, text and button use their own materials with depth test off and renderOrder 100+, so they always draw over the room.
- **Steps too short** (Phyo's play-test): with 6 s beams, by the time you look down at your ring the beam is over. Lengthened to Fluoro 12 s, LAO cine 10 s, RAO cine 10 s (~35 s per run).
- Open for M5: the card is a plain mesh + Text (UIKit card + Sources button next); trail dots could be joined into a line.
