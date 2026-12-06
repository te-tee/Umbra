---
status: approved
---

# Design brief: Umbra

Umbra is a spatial AR training Lens for new cath-lab nurses. Scatter radiation bounces off the patient every time the X-ray pedal is pressed. You can't see it or hear it, and the dosimeter badge only warns a nurse a month later.

Umbra draws that scatter field at real room scale around a virtual table, patient, C-arm and cardiologist. You step through a compressed 90-second coronary angiogram (fluoro, then LAO, then RAO cine) and watch the radiation spread across the floor as it happens. It's a standalone training simulation, clearly labelled as a demo.

The lesson is simple. The doctor works behind three shields: a ceiling glass screen, a table skirt and a side barrier. The nurse holding an awake patient's hand across the table often has none. Shields only protect people inside their shadow, and Umbra makes that shadow visible from day one.

## The one spatial moment
I press the pedal and an uneven scatter field spreads across the floor, hot on the tube side and much cooler on the detector side. The patient asks, "Can you stay with me?", so I step in and take their hand, and then I notice I'm standing in amber. I drag the rolling shield into place, its cool shadow falls over me, and the ring under my feet drops. Then the C-arm swings to RAO, the hot lobe slides onto my side of the table, and I have to move again.

## Why it belongs on glasses
- Uses: **draws in the world** (the field is painted on the floor around you, at real scale) and **leaves your body free** (you walk, reach for a hand and push a shield while you read the floor).
- Why it's better than the phone or laptop version: on a screen, scatter is a heat map you look at from above. On glasses you're standing in it. Where you put your feet *is* the lesson, and a nurse's real job is choosing where to stand and where the shield goes while their hands are busy. Existing trainers are VR headsets, iPad maps or simulator add-ons. None of them puts the field on the floor you're actually walking on.

## Product or overlay
- Type: **product**. The virtual cath lab and its scatter field are the experience.
- What the real version would sense: nothing. Umbra doesn't need to recognise anything real.
- Stand-in for the preview: none needed. The big "Next" pedal button stands in for the cardiologist's foot pedal, because a foot press can't be shown in the preview.

## Where things live
- Where the user is looking during the main task: mostly **down at the floor around their feet** and at the patient's hand, with one glance across to the C-arm when it swings.
- **Cath-lab room:** real scale on the floor. The near table edge is about **1.2 m in front of me** at start. Table about 200 cm long × 100 cm high *(default)*; patient lying on it; C-arm across the table; cardiologist standing on the far side. I start on the nurse side, near the patient's head *(default)*.
- **Doctor's three shields** (ceiling glass, table skirt, side barrier): scenery only, on the cardiologist's side. They show the contrast; I can't interact with them.
- **Scatter field:** one flat layer on the floor around the table. Amber → magenta where the dose is high, nothing drawn where it's safe or in shadow. Thin isodose lines at 2× and 4×.
- **Ring:** on the floor under my feet. Its colour and size show the relative dose where I stand.
- **Pedal button ("Next"):** big and cyan, about waist height (~95 cm) at the table edge on my side *(default)*, within easy reach from the start spot.
- **Rolling shield:** about 180 cm tall × 80 cm wide *(default)*, parked beside the table on my side, within reach. It slides upright across the floor. Like a real mobile barrier: a lead lower panel and a tinted lead-glass window I can see and reach the hand through.
- **Patient's hand spot:** a soft floor marker next to the patient's hand, radius about 45 cm.
- **"Teaching model, not a dosimeter" label:** always visible, small and low in view.
- **Debrief:** my trails drawn on the floor where I walked, plus a small light translucent card about 1 m away and slightly below eye level.

## Hands and input
- **Pedal ("Next"):** pinch (tap) the big cyan button. The beam then runs on its own for that step. The nurse doesn't control beam time; the button just moves the case on.
- **Taking the patient's hand:** when I step within about 45 cm of the hand, it glows softly. I pinch the hand to take it, or just stay in the spot for about 1.5 s while a ring on the floor fills; the patient says "Thank you." Stepping out of the spot lets go.
- **Rolling shield:** pinch to grab, then drag it across the floor. It stays upright and only slides; I don't carry it.
- **Debrief:** one big Retry button that resets the case. A small Sources button opens the sources card.
- Targets are big and highlight when aimed at.
- Voice: none during the case. N1 (2026-12-06): at the debrief I can optionally speak a short reflection note (Specs speech-to-text) or tap a quick note; notes sit in a collapsed strip on the debrief card and the latest shows as "Your plan" on the coach card next run.

## When things show
- **Intro card:** shows at start with the one-line story and a Start button; hides when I press Start.
- **Pedal button:** always in the same place. Grey and not pressable while the beam runs; turns cyan with a soft chime and the next step's label when it's ready ("Next: Fluoro" → "Next: LAO" → "Next: RAO cine").
- **Scatter field:** shows only while the beam is on, spreading out over about 0.5 s *(default)*; fades when the beam stops. Nothing shows before the first beam (no "ghost preview").
- **Ring and tick sound:** only while the beam is on. The tick gets faster as the dose under my feet rises.
- **"2× distance ≈ ¼ dose" toast:** once, the first time I step back during a beam, for about 3 s *(default)*.
- **Patient's line "Can you stay with me?":** plays once at the start of LAO *(default)*. The hand glow shows only while I'm inside the spot.
- **RAO swing:** a spatial servo sound from the C-arm, a short "RAO cine in 3…" countdown and a small arrow pointing to the C-arm (the arrow only if the C-arm is out of view). The hot lobe then moves onto the nurse side.
- **Debrief:** shows only after the case ends; the room's interactive bits get out of the way.
- **Sources card:** opens from the debrief's Sources button.
- **"Teaching model, not a dosimeter" label:** always.
- If something needs attention out of view: the chime (pedal ready), the servo sound plus arrow (C-arm swing).

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Pinching "Next: Fluoro" spreads a scatter field across the floor that is clearly hotter on the tube side than the detector side. (LEAF: tube side > detector side.)
2. Stepping from about 1 m to 2 m from the patient during the beam drops the ring to about a quarter, and the "2× distance ≈ ¼" toast shows once. (LEAF: ≈¼ at 2× distance beyond 1 m.)
3. Inside the spot the patient's hand glows; pinching it, or staying about 1.5 s, plays "Thank you"; stepping away lets go. (LEAF: holdingHand true by pinch and by staying, then false.)
4. Dragging the rolling shield between me and the patient casts a visible cool shadow on the floor, and the ring drops when I stand in it. (LEAF: at least 80% lower inside the shadow, about 0% change outside.)
5. Before RAO cine I hear the servo sound and see "RAO cine in 3…"; the C-arm swings and the hot lobe moves onto the nurse side. (LEAF: the lobe follows the tube angle.)
6. Cine is visibly hotter than fluoro at the same spot. (LEAF: cine rate is several times the fluoro rate.)
7. The pedal is grey and not pressable while the beam runs, then turns cyan with the next label and a chime.
8. After the case, the debrief shows my trail on the floor coloured by dose, the seconds spent in red, the biggest single cost (e.g. "6 s at the table edge during cine = 70%") and the eye-vs-apron line.
9. Pressing Retry resets the case; after a second run, two trails and a relative ratio show, and the ratio matches the dose maths. (LEAF test on the debrief maths.)
10. "Teaching model, not a dosimeter" is visible at every point, and no screen shows an absolute µSv number.

## The physics it must get right
All dose maths lives in one pure `dose(x, z, state)` function. The floor field, ring, trail, debrief and LEAF tests all call it.
1. The tube (entrance) side is far hotter than the detector side, up to about 10×. The hot lobe follows the tube: LAO → operator side, RAO → nurse/anaesthesia side.
2. Inverse square holds roughly beyond about 1 m from the patient. Cine is several times the fluoro rate.
3. Shields only work in their shadow: at least 80% reduction inside, about 0% outside (2D segment test on the floor, not raycasts). The apron cuts about 95% of body dose but leaves the eyes exposed (ICRP 118 eye-lens limit: 20 mSv/yr averaged over 5 years).

Disclaimer, on the sources card: "A teaching model of relative scatter, simplified from published data. Not a dosimeter or medical device; it does not replace your badge or your radiation-protection officer."

## Look
Glow and shadow: scatter glows amber → magenta, and safe ground and shield shadow are simply empty. Cyan means "you can touch this". White text on light translucent cards; nothing important dark, because the display is additive. Content sits 0.6–1.6 m away and slightly below eye level.

## Out of scope
- Absolute dose numbers (µSv). Relative units only, because we can't be honest about absolutes.
- Medical-device or dosimeter claims.
- Operator, anaesthetist or patient-dose roles; the user is always the nurse.
- A usable ceiling shield. The doctor's shields are scenery; the rolling shield carries the lesson.
- A pre-beam ghost preview of the field.
- A minimap or floating dashboard, streaks or other gamification.
- Multiplayer or an educator view.
- Recognising a real cath lab or real equipment.

## Risks and open questions
- **Dose model credibility:** it's simplified from published data, so it shows relative patterns, not exact values. Handled by relative units only, the fixed label and the sources card.
- **Real-scale room vs a real floor:** the virtual table and C-arm need real empty floor. Starting at 1.2 m keeps the room compact.
- **Narrow view:** the C-arm swing can happen out of view. Handled by the servo sound, countdown and arrow.
- **Feel unproven:** comfort over a full case, real hand tracking while dragging the shield, and how readable the floor field is on real glasses can only be judged on a SPECS device.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.
- Floor field = ONE plane with a ~32×32 procedural texture updated about 10×/s from `dose(x, z, state)`, not hundreds of tile objects. Trail = sample the camera's floor position every 0.25 s. Never move the camera; move a world root if the view must change.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
