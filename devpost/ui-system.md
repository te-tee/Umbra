# Umbra glass: UI system (R2)

Every panel in the Lens follows this file. The source of truth for the code is `Assets/Scripts/CardUI.ts` (tokens + primitives). Text lives only in `*UI.ts` (Hard Rule 3).

## 1. Job and audience
- **Who:** a new cath-lab nurse (and a hackathon judge in Interactive Preview) standing in a virtual lab while the doctor runs a case.
- **Mode:** Operate. The UI supports a body task (where you stand, holding the patient's hand). It must never be the main thing to look at. The scatter field on the floor is the hero, and the panels support it.
- **Success:** you always know the phase, whether the beam is on, and whether *you* are covered, without reading a paragraph. The judge sees a product, not a prototype ("not a website on your face").

## 2. Display truths (why the tokens look like this)
- On the device display, **alpha = luminance.** Black renders as clear, and dark panels vanish. Preview renders as normal alpha blending, and the demo video is recorded in preview. So every token must work in both.
- That means: **mid-tone glass, never black.** Bright rims carry the shape on device. Fills carry it in preview.
- The scatter field must stay the brightest, most saturated thing in view. Panels are desaturated and calmer than the floor.

## 3. Tokens

### Colour (RGBA 0–1, as `MeshKit.RGBA`)
| Token | Value | Use |
|---|---|---|
| `GLASS` | `[0.26, 0.33, 0.42, 0.86]` | Panel fill. Mid-tone cool blue-grey (replaces `PANEL`, which was too dark at 0.17). |
| `GLASS_RAISED` | `[0.34, 0.42, 0.52, 0.92]` | Chips and stat tiles placed on a panel |
| `RIM` | `[0.78, 0.88, 0.96, 1]` | 0.35 cm panel rim. Bright, so the panel shape reads on device. |
| `RIM_SOFT` | `[0.55, 0.64, 0.74, 1]` | Dividers, inactive step dots, chip outlines |
| `TEXT` | `vec4(0.91, 0.95, 0.97, 1)` | All body text. Off-white, never pure white. |
| `TEXT_DIM` | `vec4(0.70, 0.77, 0.84, 1)` | Labels, footer, secondary lines |
| `CYAN` | `[0.2, 0.9, 1.0, 1]` (existing) | **Only** things you can press: button rims, the hovered fill, the active step dot of the stepper you can tap (none for now) |
| `CYAN_FILL` / `CYAN_HOVER` | `[0.06,0.46,0.6,1]` / `[0.1,0.62,0.78,1]` | Primary capsule button fill, rest/hover |
| `AMBER` → `MAGENTA` | existing `MeshKit` (`doseColor(level)`) | **Only** dose: Exposed chip, ring arcs, beam-on dot, exposure warning |
| `PHASE_ON` | `TEXT` + `AMBER` dot | Beam ON shows as an amber dot. The beam is the dose source, so amber is allowed here. |

Rules: no green "good" colour (the safe state is *empty*, so Covered is an outlined chip with no fill). Cyan never marks status. Amber/magenta never mark a button.

### Type (world-space `Text`, `TEXT_SCALE = 4.5`; size 30 ≈ 1.35 cm cap width)
| Role | Token | Size | Colour |
|---|---|---|---|
| Brand title (intro "Umbra" only) | `hero` | 52 | TEXT |
| Title | `title` | 44 | TEXT |
| Stat number (ring centre) | `stat` | 40 | TEXT |
| Card heading (verdict, finish, sources) | `headline` | 36 | TEXT |
| Body / instruction, button label | `body` | 28 | TEXT |
| Chip label, coach title | `chip` | 24 | TEXT |
| Secondary lines (notes rows, sources text, cues) | `small` | 20 | TEXT |
| Label / footer | `label` | 18 | TEXT_DIM |

Polish 3: these are the **only** sizes on panels (`TYPE` in `CardUI.ts`; LEAF `p3_design_system` checks every card). No `TYPE.x + 2` offsets. World-anchored HUD labels (monitor, countdown, isodose, signs) keep their own scale.

Readability floor: nothing under size 18 on a panel ≥ 1 m away. Body lines ≤ 34 characters, ≤ 3 lines per block.

### Shape and space (cm, panel-local at scale 1)
- Panel corner radius 5, rim 0.35. Chips: capsule, half-height 2.2. Buttons: capsule, half-height 4 (≥ 8 cm targets, which pinch reliably).
- Card buttons (Polish 3): `BTN_HH = 4`; a single bottom button has half-width `BTN_HW = 12` and sits `CARD_INSET = 3` above the card's bottom edge (`Card.bottomButton`). Rows of buttons use the same inset at the sides and between buttons. The only smaller pressables on a card are the corner chips: Sources ⓘ top-right and Replay top-left (R4), same inset.
- Floating cards show at `CARD_SCALE = 0.85` (play-test 2026-12-07: full size filled the view).
- Replay strip (R4, `ReplayUI.ts`): follows your head at the top-left like the coach card (same offset and 0.32 scale; the coach is hidden while replaying); label (TEXT_DIM 18), RIM progress bar (not cyan: not pressable), two equal buttons Speed 1×/2× · Stop. The replayed nurse is the nurse model (fallback: a soft white glass figure, never cyan or amber).
- Spacing steps: 1.5 · 3 · 5 · 8. Panel padding is 4 and the gap between blocks is 3.
- Render order: room 0 < field/ring < panel 100 < chip/tile 104 < button face 110 < text 120 < head label 200. Panels use `panelMaterial` (normal blend, depth test off).

### Motion
- Floating cards appear with a 180 ms ease-out scale 0.92→1 and disappear at once. No bounce.
- Compact ↔ full: instant swap, with a 0.3 m distance hysteresis band so the panel never flickers.
- Beam-on dot: 1 Hz pulse (alpha 0.6↔1). The exposure warning pulses at 2 Hz. Nothing else loops.

## 4. Components (built from ColorMesh rounded rects + Text; UIKit `Button` supplies the interaction only)
| Component | Anatomy | States |
|---|---|---|
| **Panel** (`Card`) | GLASS fill, RIM border, padding 4, footer row | hidden · appearing · shown |
| **Footer** | "Teaching model, not a dosimeter · All people fictional" (`TEACHING_LABEL`). It is the head-locked teaching label: low in view during the case, docked under an open floating card. Panels don't repeat it (a duplicate read as clutter in the first preview check). | always on |
| **Chip** | Capsule, GLASS_RAISED fill or outline-only, label 24, optional 0.9 cm leading dot | neutral (RIM_SOFT outline) · dose (AMBER→MAGENTA fill, TEXT label) · empty/safe (outline only) |
| **Step dots** (phase stepper) | 5 dots, 1.1 cm, with a label under the active one only (compact) or under all (full) | done (RIM_SOFT filled) · active (TEXT filled + ring) · next (RIM_SOFT outline) |
| **Ring stat** | Arc ring r = 6, width 0.9, RIM_SOFT track, arc ∝ value, number 40 in the centre, label + sub-line 18 under. Arc colour: AMBER (MAGENTA if worse) for the dose ring; RIM for time rings (shadow, hand), since they are not dose. | first try (full arc = baseline) · retry (arc = ratio) |
| **Capsule button** | CYAN_FILL capsule, CYAN rim 0.35, label 28 | rest · hover (CYAN_HOVER) · pressed (scale 0.96) · disabled (hidden, never greyed) |
| **Tooltip** | Small chip + 3 cm leader line to its target (R3a uses it) | Learn run only |

## 5. Surfaces

### Coach card: the one card that travels with you (`CoachUI.ts`)
*Play-test 2026-12-05: a status panel fixed on the table rail was too small to read from where nurses actually stand (2–3 m back), so the status moved into the coach card (Phyo's choice).*
- **Where:** lazily follows your head at the **upper-left** of view (clear of the floor field and the table), ~16 cm wide at 75 cm, top-left corner (play-test: the first size covered too much). Hidden before Start, after the case and while a floating card is open.
- **Status rows (always):** phase stepper (Prep · Fluoro · LAO cine · RAO cine · Debrief, active label only) · beam chip (`Beam off` / `● Fluoro` / `● Cine` / `Cine in 3`, amber dot pulsing at 1 Hz) · your chip (§6).
- **Coach rows (only when the coach speaks):** title + one 2-line instruction under a divider; the card grows downward.
- **Warning:** MAGENTA fill, 2 Hz pulse.

### Floating cards (intro, debrief, sources)
They keep `showInFront` (1.4 m, slightly below eye level; may float over the near half of the table, steps closer only for the far half), capsule buttons, the head label docked under them as the footer.
- **Intro:** title "Umbra", 3-line story, one primary `Start`.
- **Debrief** (*play-test rewrite: "what's wrong, what to fix, nothing else"*), top to bottom:
  1. Run label (TEXT_DIM 18): "Retry 2 · no coach".
  2. **Verdict** (one of four, from `verdict()`): "You held their hand from the shadow." · "You held their hand, but in the scatter." · "Low dose, but the patient was alone." · "High dose, and the patient was alone."
  3. **Two rings:** *Your dose* = % of standing unshielded at the bed through the same case (sub-line: "of standing at the bed", or "first try: 2%" on retries; quiet RIM arc when low, amber→magenta above) · *Hand held* (s, sub-line "8 s of it shielded" / "not held").
  4. **One next line:** the fix for that verdict ("Fix: when they ask, shield up and take the hand from the shadow.").
  5. Buttons: `Learn again` (Learn run) · `Assess` (primary) · `Sources` (small).
  - R3a: an amber **gear line** under the verdict names the most important skipped item ("No lead glasses: your eyes got all of it.").
  - R3b **Assess debrief:** headline = "Pass: you held their hand from the shadow." / "Try again: hold the hand 10 s, mostly from the shadow."; the next line is replaced by one line per cue ("RAO cine: out of direct scatter in 1.8 s"); the trail is revealed on the floor.
  Dropped after the play-test: "Biggest cost: 92% of your dose" (a share of *your own* small dose read as an alarm), "1.6× your first try" (a ratio of two small doses read as failure), seconds-in-shadow ring.
- **Sources:** disclaimer, apron line, sources, floor-line legend, credits, `Back`.

### Gear rack (R3a, `GearRack.ts`)
Left of the start spot. Apron, thyroid collar, lead glasses, badge: code-built mid-tone props, each with a **cyan outline** (tap target). Tap = put on (goes on at pinch release). A small "Gown up" sign lists what is still on the rack and has `Ready`, which starts the case. **Every run starts with Prep** and the gear goes back on the rack between cases; in Assess the sign shows no list (remember the glasses yourself). The spoken time-out is first run only. The coach card says "Gown up first" during Prep.

### Tooltips (R3a, `Tooltips.ts`)
Learn runs only, after Prep: small glass chips on the X-ray tube, the detector and the shield's shadow. They name parts, never where to stand.

### Run modes (R3b)
- **Learn:** coach card, tooltips, floor field, ring, isodose lines, shadow edge, toast, countdown, dose tick.
- **Assess:** only the doctor's voice (with subtitles), the ceiling monitors and the patient. Field, ring, isodose lines, shadow edge, coach card, tooltips, toast, countdown, cue arrow and tick are all hidden. The teaching label stays.

### Head-locked items
Only the teaching label (low in view) and the coach card. No other HUD, no bottom nav.

## 6. Data rules
- **Your chip:** `ratio = dose(you, state) / dose(you, stateWithoutShields)`. `You: covered` when the beam is on and ratio ≤ 0.5. Unshielded but below the coach's warning level (`WARN_DOSE`) → `You: low` (outline only), so chip and coach never disagree. Otherwise `You: exposed`, fill AMBER→MAGENTA by `doseLevel(dose(you, state))`. Beam off → `You: ready`. Pure `youChip(x, z, state, exposedAt)` in `Dose.ts`.
- **Debrief:** `Debrief.summarize(samples, ref)` adds `refTotal` (dose at the hand spot `BEDSIDE_REF`, unshielded, same beam samples) and `share = total / refTotal`. `verdict()`: held ≥ 3 s → shielded ≥ 70 % ? handShadow : handExposed; else share ≤ 25 % ? aloneLow : aloneHigh. Standing 2.5 m back gives ~17 %, the start spot ~45 %, the hand circle 100 %.
- Relative units only: ring numbers are percentages of the bedside dose or seconds, never µSv.

## 7. Visibility budget
Exactly one panel at a time: the coach card during the case, a floating card otherwise (the coach card hides while one is open). No floating card opens during countdown or beam.

## 8. Anti-goals
- No black or near-black fills, no pure-white blocks, no glow on text.
- No walls of text: any block over 3 lines gets split or cut.
- No green "safe", and no cyan status.
- No head-locked panels besides the coach card and the teaching label.
- No numbers in µSv.

## 9. LEAF done checks
R3a: `r3a_gown_up_tips` (tap gear on the rack, Ready ends Prep, skipped glasses reach the debrief, tooltips only on Learn runs).
R3b: `r3b_assess` (cue responses and the Pass rule recomputed from samples; nothing dose-related visible during an Assess beam; card matches the recompute; trail revealed).

R2:
1. `r2_you_chip`: in the shadow → `You: covered`; out → `You: exposed`; far and unshielded → `You: low`. All match `youChip()` recomputed from `dose()`.
2. `r2_one_panel_in_beam`: no coach card behind the intro; during the beam no floating card, the coach card shows Fluoro + your chip; it steps aside for the debrief (two rings).
3. `r2_debrief_verdict`: `refTotal` and `share` recomputed from `dose()`; the four verdicts for back/bed/hand-open/hand-shielded runs; `Retry` → uncoached, `With coach` → coached.
4. Existing tests stay green (M4/M6 now check the share and the hand ring instead of the old text).
