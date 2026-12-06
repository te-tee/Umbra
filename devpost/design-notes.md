# Design notes (updated after each play-test)

## 2026-12-05 — Training coach, shield grab fix, bigger room (Phyo's play-test)

- **"Sometimes I can't move the shield."** Only the lead panel and top rail were grabbable; the cyan side posts (cyan = interactable) and the window were not. Now the posts always grab, and the window grabs except while the patient's hand is waiting to be taken through it.
- **Room felt small.** The lab is now ~15 x 14 m, so you can back off ~6.5 m without leaving the walls.
- **Coach panel (Phyo's idea).** A small glass panel follows the nurse low-left in view (never over the table): step dots (Time-out, Fluoro, LAO cine, RAO cine, Debrief), a title and one instruction. The first run is coached ("Beam coming: stand back or behind the shield", "The patient needs you: shield first", "Cine on your side"); the retry is not, so the debrief ratio shows what was kept. The exposure warning shows on every run: in direct scatter at 2x or more, unshielded, the panel pulses magenta with "Direct scatter! Step back N steps, or get behind the shield" and two short beeps. N comes from dose() and inverse square.
- First panel was too big for the narrow view (cut off, covered the table); shrunk to ~19 x 8 cm.
- LEAF 17/17 pass (new: r1_coach_warns).

## 2026-12-05 — R1 real lab + the doctor runs the beam (agent preview walk-through)

- **The room looked like mannequins next to other entries.** Now: CC BY 4.0 Sketchfab models: a doctor in scrubs and mask with a lead apron and thyroid collar, a patient with a real face lying under the drape, the C-arm, ceiling monitors, ECG, IV stand and crash cart. Credits are on the sources card.
- **The nurse pressed the beam pedal; in a real lab the doctor does.** The nurse's pedal is gone. After Start the doctor calls the time-out, then "Fluoro", "Going LAO", "Cine!", "Going RAO", with subtitles above him and the beam state on the ceiling monitor. The voice is local Kokoro TTS.
- **The C-arm download is a mobile unit on a cart.** Only its arc rotates, sliding through a collar on a ceiling column (like fixed cath-lab C-arms), so the cart never sits where the nurse stands.
- **Black monitor screens vanish on the glasses.** They got faint slate faces so the text reads.
- Patient: his own arms and legs are hidden; the drape and the existing interactive arm and hand stand in for them.
- LEAF 16/16 pass (new: r1_doctor_runs_case). Unproven: Lens size ≤ 25 MB and frame rate with the models.
- **The preview room was a living room / evening outdoor.** Added a virtual cath-lab room (white walls, wipe-clean lower band, grey vinyl floor, ceiling light panels, control-room window, lead door with an "X-ray in use" lamp that lights with the beam, lead aprons on a rack). It shows only in Lens Studio: on Spectacles the real lab is the room, and a bright virtual wall would glow over it (`labShellOnDevice` input to force it). Preview set to the "Plane" scene so nothing bleeds through the additive preview.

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

## 2026-12-05 — R2 "Umbra glass" UI (preview play-tests)

- **Bedside status panel was too small.** Fixed on the table rail, it was unreadable from where Phyo actually stood (2–3 m back). Fix: the stepper, beam chip and "You:" chip moved into the coach card, which lazily follows you in the top-left corner (smaller: 0.42 scale) so it never covers the floor field or the table.
- **Chip and coach disagreed.** The chip said amber "exposed" while the coach said "Low scatter here". Fix: a "You: low" state at the coach's warning level, so the two always agree.
- **Debrief confused** (Phyo: "I stayed at the back outside amber, why a biggest cost?"). "92% of your dose" was a share of a tiny dose, and "1.6× your first try" compared two small doses. Fix: a verdict ("Low dose, but the patient was alone."), your dose as % of standing at the hand circle, hand held (s, shielded part), one "Fix:" line. Standing well back is ~17%, the start spot ~45%.
- **No way back to a coached run.** Fix: "With coach" next to "Retry" on the debrief.
- **Debrief opened too close** and clipped its buttons. Fix: floating cards open at 1.4 m and may float over the near half of the table (they draw on top).
- **Hand circle crowded by the shield.** Fix: moved 20 cm further from the table toward the nurse.
- **Patient's head hung off the table.** Fix: table 25 cm longer at the head end + a pillow (patient not moved: the chest is the scatter source).
- **Footer duplicated** the head-locked teaching label. Fix: panels don't repeat it; the head label is the footer.

## 2026-12-05 — R3a gown-up + R3b Assess (preview walk-through)

- **Gown-up by tapping real gear** (Phyo: more immersive than toggles). Rack left of the start spot; apron, thyroid collar, lead glasses, badge with cyan outlines; a sign lists what's left and has Ready.
- **Tap hung the simulated hand.** Hiding an item on pinch start left the interactor waiting for a release on a hidden object (real hands could glitch the same way). Fix: items go on at pinch release.
- **Sign text collided** with the Ready button (four items listed). Fix: taller sign, re-spaced.
- **Assess hides everything dose-related**: field, ring, isodose lines, shadow edge, coach card, tooltips, toast, countdown, cue arrow, tick. Doctor subtitles and the ceiling monitors stay (real cues a nurse has).
- **Assess debrief**: Pass / Try again + one line per cue ("RAO cine: stayed in direct scatter"); trail revealed. Cue lines lifted 1.5 cm off the buttons.
- Open: coach lines that still name the answer ("Shield up before it fires") vs the R3a rule "name the cue, never the answer".

## 2026-12-06 — M7 judge walk-through (Phyo's play-test)

- **Nothing felt off** across Prep → Learn → debrief → Assess → reveal. LEAF 22/22 pass; GLB models ~184k tris.
- **Bed feels closer than it is in the preview.** Phyo felt "at the bed" while still short of the hand circle. Cause: the preview's narrow Specs field of view with no feet or body in view, not the circle (real scale, correct for a nurse at a real bed). Not changed: moving the circle would put the hand out of real reach and shift the debrief's bedside reference. Cue that already exists: the hand glows cyan once you are in reach. Feel unproven: depth judgement on real glasses.
- Coach wording kept as built (decision in `DECISIONS.md`): the Learn coach may name the answer; Assess has no coach.
- **Patient voice** (Phyo): now Kokoro TTS `bm_lewis` (a different man from the doctor's `am_michael`). Sources card: "Voices: Kokoro TTS." (shortened so the line stays on the card).
- **Patient asked too late** (Phyo): "Can you stay with me?" played at the LAO beam start. Now it plays the moment Fluoro ends, before the doctor's "Going LAO" (4 s gap, no overlap); the hand circle opens then too. hand_take_release now checks the hand is active between Fluoro and LAO. LEAF 22/22.

## 2026-12-06 — N1 reflection notes (Phyo's play-test)

- **Voice works in the preview** (spike): Specs ASR transcribes in the visible Preview 1 panel once logged in to My Lenses with the macOS mic permission on; the hidden headless preview gets no audio, so LEAF injects transcripts.
- **Notes only at the end of a round, optional**: a collapsed strip on the debrief card (Notes · Add a note? · Speak a note); the panel drops down with the newest 3 notes (each with Delete) and 3 quick notes. No typing.
- **"Your plan" line cut off mid-sentence** (Phyo). Replaced by a collapsed "Notes" capsule above the coach card; pinch → newest 2 notes in full (max 3 lines each). It opens upward so it never covers the coach card; a coach warning collapses it.
- **Strip corners looked half round, half sharp** (Phyo): corner radius was larger than the strip's half-height. Glass corners now clamp to the shape size.
- **Coach card**: smaller (0.42 → 0.32) and lower; stepper shows 4 steps (Prep, Fluoro, LAO cine, RAO cine) — the Debrief dot could never light (the card hides at the debrief).
- **Teaching label too big during the run** (Phyo): smaller while the case runs (2.6 → 1.6), full size under cards.
- **Note count** removed from both strips (Phyo: just "Notes").
- Open (next branch): Assess "Try again" at 9 s held — the 10 s bar equals the LAO beam, so it silently required holding during RAO; and a Finish button to end the session.

## 2026-12-06 — N2 fair Assess + Finish (Phyo's play-test)

- **Assess said "Try again" at 9 s held, 1% dose** (Phyo let go for RAO cine on purpose). Cause: the 10 s bar equalled the LAO beam, so it silently required holding through RAO. Now 6 s (≥ 70 % shielded); Try again names what is missing; letting go for RAO gets a tip ("behind the shield you could stay"), not a fail.
- **No way to end** (Phyo): Finish on the debrief → "Session complete" card (runs, Assess result, best dose, best hand hold, notes, how to close the Lens) → Start over clears runs and notes for the next person.
- LEAF 24/24 (new n2_finish found a tie bug in "best hand hold": fixed).
- **Patient voice sounded too calm** (Phyo, 2026-12-06): Kokoro `bm_lewis` read "Can you stay with me?" flat, with no pain or fear. Replaced with ElevenLabs v3 "George" (male), using emotion tags (in pain, shaky breath, scared): "Nurse… can you… can you stay with me?" and a weak, relieved "Thank you." Picked from three voices (Brian, George, Roger). Same asset files, so the scene wiring is unchanged.
