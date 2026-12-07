# Umbra

### See the X-ray scatter you're standing in.

> **Shields only work in their shadow. Umbra shows you the shadow.**

A Snap Spectacles Lens that teaches new cath-lab nurses where to stand. A virtual cardiologist runs a coronary angiogram while the scatter blooms on your real floor, at real scale.

[![Watch the Umbra demo on YouTube](docs/story/demo-thumbnail.jpg)](https://youtu.be/BUvIndKWQ-k)

**▶ Demo video:** [youtu.be/BUvIndKWQ-k](https://youtu.be/BUvIndKWQ-k) · **Design brief:** [`devpost/design-brief.md`](devpost/design-brief.md) · Built for **Learn AR with SPECS** in Lens Studio 5.25.1

> ⚠️ **Teaching model, not a dosimeter.** Relative scatter only, simplified from published data. Not a medical device. Fictional case.

---

## The problem

Every press of the X-ray pedal scatters radiation off the patient into the room. You can't see it. Your dosimeter badge tells you **a month later**.

| | Shields |
|---|---|
| 🩺 Cardiologist | **3 fixed**: ceiling glass, table skirt, side barrier |
| 🤝 Nurse | **1 rolling shield**, and holding the patient's hand pulls her out of its shadow |

And the danger moves: when the C-arm swings LAO → RAO, the hot side swings onto the nurse. New nurses learn this from slides. **Umbra lets them stand in it.**

## How a session goes

| | Step | What you see |
|---|---|---|
| 1 | **Gown up** | Apron, thyroid collar, glasses from the rack |
| 2 | **Fluoro** | The doctor calls it. The field blooms amber → magenta, hottest on the tube side. A ring under your feet shows your dose |
| 3 | **Roll the shield in** | Its shadow (white edge) is the only safe ground. Step in and the ring drops |
| 4 | **"Can you stay with me?"** | Beam off: take the patient's hand. On *"Cine in 3"*: let go and step back. Late? The coach turns magenta and **your view flashes red** |
| 5 | **Going RAO** | The hot lobe slides onto your side. Move again |
| 6 | **Debrief** | Your dose vs. standing at the bed, comfort between runs, seconds of hand in the beam, and one fix |
| 7 | **Replay** | A nurse model walks your run again from a fixed side view (1× / 2×). Watch the moment you were late |
| 8 | **Note to self** | Speak it (Specs speech-to-text) or tap a quick note. It rides along on your next run |
| 9 | **Learn → Assess** | Assess hides the field and the coach. Just the doctor's cues and your memory |
| 10 | **Finish** | Session card (runs, result, best dose, your notes), then **Start over** for the next nurse |

**Assess pass:** comfort ≥ 3 s with the beam off · 0 s of hand in the beam · ≥ 70% of beam time in the shadow.

![One Learn run: comfort the patient in the pause, let go on the countdown, stand in the shield's shadow during the beam](docs/story/timeline.png)

![The training loop: Learn, Debrief, Replay, Note, Learn again, Assess, Finish](docs/story/loop.png)

### Why glasses, not a phone
On a screen, scatter is a heat map you look down at. On glasses you're **standing in it**, and where you put your feet *is* the lesson. Existing trainers are VR headsets, iPad maps or simulator add-ons; none puts the field on the floor you're walking on.

## The physics

One pure function, [`dose(x, z, state)`](Assets/Scripts/Dose.ts), drives the floor, ring, trail, debrief, coach and tests.

| Rule | In Umbra | LEAF test |
|---|---|---|
| Tube side is up to ~10× hotter, and the lobe follows the tube | Asymmetric field that swings with the C-arm | `Rule1TubeSideHotter`, `LobeFollowsTube` |
| Inverse square beyond ~1 m; cine ≫ fluoro | 2× distance ≈ ¼ dose | `Rule2InverseSquare`, `ToastOnce` |
| Shields only work in their shadow | ≥ 80% cut inside, ~0% outside; white shadow edge | `Rule3ShieldShadow`, `ShieldDragCastsShadow`, `M6ShadowEdge` |

Both figures are computed from `dose()` itself, not drawn by hand:

![Top-down floor map from dose(): in LAO cine the hot lobe is on the doctor's side; in RAO it swings onto the nurse's side. The shield's shadow stays empty](docs/story/floor-map.png)

![Inverse square from dose(): 1 m = 1.00, 2 m = 0.25; cine is 4x fluoro; cine in the shield's shadow is below fluoro in the open](docs/story/inverse-square.png)

**Relative units only, never µSv.** The numbers change from lab to lab. The rules don't.

## Results

- ✅ **29 / 29 LEAF scenarios pass** in the Lens Studio preview: physics, hand and comfort, edge warning, shield shadow, doctor timeline, coach, debrief maths, Assess rule, notes, Finish, replay, field effects and panel design ([`Assets/Tests/`](Assets/Tests)).
- Every milestone signed off with a preview walk-through ([`devpost/design-notes.md`](devpost/design-notes.md)).
- **Not yet on a device:** comfort over a full case, real hand tracking on the shield, and floor readability on glasses. We had no Spectacles.
- **Honest limit:** no behaviour-change evidence yet. A pre/post badge or quiz study would test it.

## Run it

1. Open `Umbra.esproj` in [Lens Studio 5.25.1](https://ar.snap.com/download).
2. **Preview** panel → SPECS device → **Interactive Preview**.
3. **WASD** move · **Q/E** down/up · **right-drag** look · **click** pinch.
4. Press **Start**, gown up and watch the floor.

- **Tests:** open the LEAF panel and run the scenarios registered in `Assets/Tests/LeafIndex.ts`.
- **Voice notes** need a Snap login in Lens Studio, mic permission and a visible Preview panel. Quick-note chips always work.
- **On Spectacles:** push from Lens Studio. The lab walls hide on device; your real room is the lab.

## How it's built

TypeScript `BaseScriptComponent`s with SIK + UI Kit, tested with LEAF. **Built end to end with Claude Code + the CLAD plugin + the Lens Studio MCP.**

| File | Role |
|---|---|
| `Dose.ts` | The teaching model: lobe, inverse square, cine factor, shield shadow |
| `CaseState.ts` · `UmbraMain.ts` | Case timeline · entry point and wiring |
| `FloorField.ts` · `FloorSpecks.ts` | 48×48 vertex-coloured floor mesh, ripple on beam start, rising specks |
| `FootRing.ts` · `IsodoseLines.ts` · `ShadowEdge.ts` | Dose ring, 2× / 4× lines, shadow edge |
| `Shield.ts` · `PatientHand.ts` · `EdgeWarning.ts` | Draggable shield, the patient's hand, red edge warning |
| `Coach.ts` · `Tooltips.ts` | Learn-run coach and step-back hints |
| `Debrief.ts` | Pure debrief maths: trails, biggest cost, Assess result, summary |
| `Replay.ts` · `ReplayUI.ts` | Plays the recorded run back (pose interpolation, 1× / 2× clock) · the replay strip |
| `Notes.ts` · `VoiceNote.ts` | Notes store · ASR with a chips fallback |

**Choices worth defending:**
- **One floor mesh, not hundreds of tiles.** One draw call, recoloured 10×/s on glasses.
- **Shadow = 2D segment test, not raycasts.** Exact for an upright shield, easy to test.
- **The camera never moves, the world root does.** Comfort rule on SPECS.
- **Additive display:** black is transparent, so safe ground is simply *empty*. Cyan = touchable.
- **No scatter preview before the beam.** Scatter only exists while the beam is on.

## Sources

1. UZ Leuven / FANC: [Radiation protection in the cath lab](https://fank.fgov.be/system/files/radiation-protection-cathlab-uz-leuven.pdf)
2. [Ray-cast scatter estimation, PMC5689942](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5689942/)
3. ICRP Publication 118: eye-lens limit 20 mSv/yr averaged over 5 years
4. BIR: [Radiation screens](https://bir.org.uk/media/472127/2._radiation_screens_pd_final.pdf) · Stanford EHS: [When is a lead apron effective](https://ehs.stanford.edu/manual/radiation-protection-guidance-hospital-staff/when-lead-apron-effective-and-appropriate)
5. University at Buffalo: [3D scattered radiation distributions](https://researchconnect.buffalo.edu/en/publications/determination-of-3d-scattered-radiation-distributions-from-the-zu/)

## Credits

3D models from Sketchfab, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (some split, re-posed or decimated): [Doctor](https://sketchfab.com/3d-models/doctor-31c09ab8b098489b8c46712650e45bac) (Box Games) · [Patient](https://sketchfab.com/3d-models/patient-5f8a34efe087460d927b380c4b72cfb2) (Elite engineer) · [C Arm Xray Device](https://sketchfab.com/3d-models/c-arm-xray-device-08e65d9a5caa4dcf9338e1b980a9ec00) (laurentiubodisteanu) · [Operating Room Roof Monitors](https://sketchfab.com/3d-models/operating-room-roof-monitors-359aea63962d467cb81b42d942870644) (kareem.elgayyar) · [ECG Monitor](https://sketchfab.com/3d-models/ecg-monitor-47e72cd57f45414aa82e41342b299b5b) (demagdev) · [IV Stand and Bag](https://sketchfab.com/3d-models/iv-stand-and-bag-a93a8e70ecd2459c99e7812c6e09b88c) (Somar52) · [Pediatric Code Cart](https://sketchfab.com/3d-models/pediatric-code-cart-e55eb8ea1d6c47f1a4880e5532983850) (Mikpultro) · [Nurse Surgical Rigged](https://sketchfab.com/3d-models/nurse-surgical-rigged-0abc982946cf445fa6c0b68a20e1514f) (bachelorgkv, replay)

Voices: doctor by [Kokoro TTS](https://github.com/hexgrad/kokoro) (Apache 2.0, local) · patient by [ElevenLabs](https://elevenlabs.io) v3. Sound effects: CLAD local synthesis.
