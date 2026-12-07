# Umbra: see the X-ray scatter you're standing in

> **Shields only work in their shadow. Umbra shows you the shadow.**

A Snap Spectacles (SPECS) Lens that trains new cath-lab nurses to protect themselves from scattered X-rays. It draws the scatter on the floor at real room scale while a virtual cardiologist runs a coronary angiogram.

Built for the **Learn AR with SPECS** hackathon in Lens Studio 5.25.1 with CLAD + the Lens Studio MCP.

**Demo video:** _coming soon (YouTube link)_ · **Design brief:** [`devpost/design-brief.md`](devpost/design-brief.md)

> ⚠️ **Teaching model, not a dosimeter.** Umbra shows *relative* scatter, simplified from published data. It is not a dosimeter or medical device and does not replace your badge or your radiation-protection officer. The case is fictional.

---

## The problem

Each time the cardiologist presses the X-ray pedal, radiation scatters off the patient into the room. You can't see it, hear it or feel it. A nurse's dosimeter badge reports the dose **a month later**, long after anyone can remember where they were standing.

The cardiologist works behind three shields: a ceiling glass screen, a table skirt and a side barrier. **The nurse holding an awake patient's hand across the table often has none.** And the danger moves: when the C-arm swings from LAO to RAO, the hot side of the scatter swings onto the nurse's side of the table.

New nurses learn the rules from slides: the tube side is hotter, double the distance means a quarter of the dose, a shield only protects you inside its shadow. Umbra lets them **stand in it** instead.

## What it does

1. **A real-scale cath lab around you.** There's a table, a patient under a drape, a C-arm, ceiling monitors and a cardiologist in a lead apron, on the floor you're really standing on.
2. **The doctor runs the case.** After the time-out he calls *"Fluoro"*, *"Going LAO"*, *"Cine!"* and *"Going RAO"*. Each call is a cue the nurse must answer. The doctor never tells you where to stand.
3. **The scatter blooms on the floor** while the beam is on. A ripple runs out from the patient when the beam fires (with a gap where the shield's shadow falls), then the field glows amber to magenta where the dose is high, hot on the tube side, with faint specks rising from the hottest floor. It stays empty where you're safe or in shadow. A ring under your feet shows the relative dose where you stand.
4. **The patient asks, "Can you stay with me?"** Between runs, while the beam is off, the doctor pauses so you can take their hand. On his *"Cine in 3"* countdown you let go and step behind the rolling lead shield. Its cool shadow (traced by a white edge) falls over you and the ring drops. Still holding the hand, or standing unshielded at the table edge, when the beam fires? A red frame pulses at the edge of your view and the hand lets go. (Staff shouldn't hold patients during exposures; real practice is to comfort them, then step out before the beam comes back.)
5. **The C-arm swings to RAO.** The hot lobe slides onto your side and you have to move again.
6. **Debrief.** Your trail is drawn on the floor where you walked, coloured by dose. The card shows seconds in red, your biggest single cost (e.g. *"6 s at the table edge during cine = 70% of your dose"*), how long you comforted the patient between runs and whether your hand was in the beam (it should be 0 s). After a retry it shows both trails and the ratio between them.
7. **Learn → Assess.** The **Learn** run is coached. The **Assess** run hides the field and the coach: you have to answer the doctor's cues from memory. To pass: comfort the patient ≥ 3 s while the beam is off, 0 s of hand during the beam, and ≥ 70% of beam time in the shield's shadow.
8. **Reflect and finish.** You can speak a short note at the debrief (Specs speech-to-text) or tap a quick note. Your notes sit in a strip during the next run. **Finish** shows a session card (runs, Assess result, best dose, best comfort between runs, notes), and **Start over** clears it for the next nurse.

### Why glasses, not a phone
On a screen, scatter is a heat map you look at from above. On glasses you're standing in it. **Where you put your feet is the lesson**, and a nurse's real job is choosing where to stand and where the shield goes while their hands are busy. Existing trainers are VR headsets, iPad maps or simulator add-ons. None of them puts the field on the floor you're actually walking on.

## The physics (must be right)

All dose maths lives in one pure function, [`dose(x, z, state)`](Assets/Scripts/Dose.ts). The floor field, ring, trail, debrief, coach and LEAF tests all call it.

| Rule | In Umbra | LEAF test |
|---|---|---|
| The tube (entrance) side is far hotter than the detector side (up to ~10×), and the hot lobe follows the tube (LAO → doctor's side, RAO → nurse's side) | Asymmetric floor field; the lobe moves with the C-arm swing | `Rule1TubeSideHotter`, `LobeFollowsTube` |
| Inverse square roughly holds beyond ~1 m; cine is several times the fluoro rate | Ring drops to ~¼ at 2× distance; "2× distance ≈ ¼ dose" toast | `Rule2InverseSquare`, `ToastOnce` |
| Shields only work in their shadow (≥ 80% inside, ~0% outside); the apron cuts ~95% of body dose but not the eyes | 2D segment test on the floor plane; shadow edge; apron/eye line on the sources card | `Rule3ShieldShadow`, `ShieldDragCastsShadow`, `M6ShadowEdge` |

Only **relative units** are shown, never absolute µSv: the numbers change from lab to lab, but the rules don't. Umbra trains cue → action on cues every real lab has (the C-arm swing, the word "cine", the shield's shadow).

## Results

- **28 / 28 LEAF scenarios pass** in the Lens Studio preview ([`Assets/Tests/`](Assets/Tests)). They cover the physics rules, the hand (by pinch and by staying in the spot), comfort between runs and the edge warning, the shield shadow, the doctor's case timeline, the coach warnings, the debrief maths, the Assess pass rule, reflection notes, the Finish card, the floor field's ripple and specks, and the panel design system.
- Each milestone was signed off with a preview walk-through and play-test; findings are in [`devpost/design-notes.md`](devpost/design-notes.md).
- About 184k triangles in the imported models.
- **Proven in the preview, not yet on a device:** comfort over a full case, real hand tracking while dragging the shield, and how readable the floor field is on real glasses. We had no SPECS device.
- **Honest limit:** there's no behaviour-change evidence yet. A pre/post study (badge dose or a quiz) would test it.

## How to run

**Needs:** [Lens Studio 5.25.1](https://ar.snap.com/download) (macOS or Windows).

1. Clone the repo and open `Umbra.esproj` in Lens Studio 5.25.1.
2. In the **Preview** panel, choose the SPECS device and **Interactive Preview**.
3. Controls: **WASD** to move, **Q/E** down/up, **right-drag** to look, **click** to pinch.
4. Press **Start** and gown up. When the patient asks, take their hand while the beam is off; on the countdown, let go and step behind the shield. Watch the floor.

Voice notes need you to be logged in to Lens Studio with your Snap account, macOS microphone permission and a visible Preview panel. The quick-note chips work without them.

**Run the tests:** open the LEAF panel (installed with the project's LEAF package) and run the scenarios in `Assets/Tests/`. They're registered in `Assets/Tests/LeafIndex.ts`.

**On Spectacles:** push the Lens from Lens Studio to a paired device. The virtual lab walls are hidden on the device (your real room is the lab); the table, patient, C-arm and doctor stay.

## How it's built

TypeScript components extending `BaseScriptComponent`, using the Spectacles Interaction Kit (SIK) and UI Kit for interaction and LEAF for tests. The whole Lens was built with **Claude Code + the CLAD plugin + the Lens Studio MCP**, from the brief in `devpost/design-brief.md`.

| File | Role |
|---|---|
| `Dose.ts` | Pure `dose(x, z, state)` teaching model: lobe, inverse square, cine factor, shield shadow |
| `CaseState.ts` | Case timeline: time-out → Fluoro → LAO → RAO cine → debrief |
| `UmbraMain.ts` | Entry point: builds the world root and wires everything |
| `FloorField.ts`, `FloorSpecks.ts` | One vertex-coloured floor mesh (48×48 cells) from `dose()`, ~10×/s (30×/s during the beam-start ripple); rising specks from hot floor |
| `FootRing.ts`, `IsodoseLines.ts`, `ShadowEdge.ts` | Ring under your feet, 2× / 4× floor lines, shield shadow edge |
| `Shield.ts`, `PatientHand.ts`, `EdgeWarning.ts` | Rolling lead shield (drag), patient's hand (pinch or stay, only with the beam off), red edge warning when the beam fires on you |
| `Room.ts`, `RigPose.ts`, `LabShell.ts` | Imported models, doctor pose, preview-only lab walls |
| `Coach.ts`, `Tooltips.ts` | Learn-run coach, step-back warnings (N steps from inverse square) |
| `Debrief.ts` | Pure debrief maths: trails, ratio, biggest cost, Assess result, session summary |
| `Notes.ts`, `VoiceNote.ts` | Reflection notes store; ASR wrapper with a chips fallback |

**Design choices worth knowing:**
- **One vertex-coloured floor mesh, not hundreds of tiles.** One draw call, cheap enough to recolour 10×/s on glasses.
- **Shield occlusion is a 2D segment test on the floor, not raycasts.** It's exact for an upright shield and easy to test.
- **The camera never moves; only the world root does.** That's the SPECS rule for comfort.
- **Additive display:** black renders as transparent, so safe ground is simply *empty*, cyan means interactable, and panels are mid-tone glass, never black.
- **No ghost preview before the beam.** Scatter only exists while the beam is on.

## Sources

1. UZ Leuven / FANC: [Radiation protection in the cath lab](https://fank.fgov.be/system/files/radiation-protection-cathlab-uz-leuven.pdf)
2. [Ray-cast scatter estimation, PMC5689942](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5689942/)
3. ICRP Publication 118: eye-lens limit 20 mSv/yr averaged over 5 years
4. BIR: [Radiation screens](https://bir.org.uk/media/472127/2._radiation_screens_pd_final.pdf) · Stanford EHS: [When is a lead apron effective](https://ehs.stanford.edu/manual/radiation-protection-guidance-hospital-staff/when-lead-apron-effective-and-appropriate)
5. University at Buffalo: [3D scattered radiation distributions](https://researchconnect.buffalo.edu/en/publications/determination-of-3d-scattered-radiation-distributions-from-the-zu/)

## Credits

3D models from Sketchfab, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (some were split, re-posed or decimated):

| Model | Author |
|---|---|
| [Doctor](https://sketchfab.com/3d-models/doctor-31c09ab8b098489b8c46712650e45bac) | Box Games |
| [Patient](https://sketchfab.com/3d-models/patient-5f8a34efe087460d927b380c4b72cfb2) | Elite engineer |
| [C Arm Xray Device](https://sketchfab.com/3d-models/c-arm-xray-device-08e65d9a5caa4dcf9338e1b980a9ec00) | laurentiubodisteanu |
| [Operating Room Roof Monitors](https://sketchfab.com/3d-models/operating-room-roof-monitors-359aea63962d467cb81b42d942870644) | kareem.elgayyar |
| [ECG Monitor](https://sketchfab.com/3d-models/ecg-monitor-47e72cd57f45414aa82e41342b299b5b) | demagdev |
| [IV Stand and Bag](https://sketchfab.com/3d-models/iv-stand-and-bag-a93a8e70ecd2459c99e7812c6e09b88c) | Somar52 |
| [Pediatric Code Cart](https://sketchfab.com/3d-models/pediatric-code-cart-e55eb8ea1d6c47f1a4880e5532983850) | Mikpultro |
| [Nurse Surgical Rigged](https://sketchfab.com/3d-models/nurse-surgical-rigged-0abc982946cf445fa6c0b68a20e1514f) (replay) | bachelorgkv |

Doctor voice: [Kokoro TTS](https://github.com/hexgrad/kokoro) (Apache 2.0), generated locally. Patient voice: [ElevenLabs](https://elevenlabs.io) v3 ("George", with emotion tags for pain and fear). Sound effects: generated with CLAD's local synthesis.
