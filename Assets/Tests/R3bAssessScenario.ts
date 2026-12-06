/**
 * LEAF: r3b_assess — the Assess run proves the lesson transfers.
 * Pure: cueResponses() finds each beam start and the time until you are out of
 * direct scatter (shadowed or below WARN_DOSE), recomputed here from dose();
 * assessResult() = pass (hand held >= ASSESS_HOLD_S = 6 s, >= 70 % shielded) / short / exposed.
 * Live: the debrief's Assess button starts an Assess run; during its beam nothing
 * dose-related is visible (field, ring, isodose lines, shadow edge, coach card,
 * tooltips, tick); its debrief shows Pass / Try again and cue lines that match a
 * recompute from the recorded samples.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { WARN_DOSE } from "../Scripts/Coach"
import { ASSESS_HOLD_S, BEDSIDE_REF, SAMPLE_DT, TrailSample, assessPass, assessResult, cueResponses, sampleAt, summarize } from "../Scripts/Debrief"
import { cueText, passText } from "../Scripts/DebriefUI"
import { DoseState, ISO_X, ISO_Z, ShieldSegment, dose } from "../Scripts/Dose"
import { getMain, placeUserAt } from "./UmbraTestUtils"

@component
export class R3bAssessScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()

    // 1. Pure cue responses: hot spot for 2 s, then behind a shield.
    const hot = { x: BEDSIDE_REF.x, z: BEDSIDE_REF.z }
    const midX = (ISO_X + hot.x) / 2
    const midZ = (ISO_Z + hot.z) / 2
    const shield: ShieldSegment = { ax: midX - 40, az: midZ, bx: midX + 40, bz: midZ }
    const rao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30, shields: [shield] }
    const open: DoseState = { ...rao, shields: [] }
    const off: DoseState = { ...rao, beamOn: false }
    expect(dose(hot.x, hot.z, open) >= WARN_DOSE, "test spot is in direct scatter").toBe(true)
    const run: TrailSample[] = []
    for (let i = 0; i < 4; i++) run.push(sampleAt(hot.x, hot.z, off)) // beam off: no cue
    for (let i = 0; i < 8; i++) run.push(sampleAt(hot.x, hot.z + 200, rao)) // 2 m further out, same spot all beam
    for (let i = 0; i < 4; i++) run.push(sampleAt(hot.x, hot.z, off))
    for (let i = 0; i < 8; i++) run.push(sampleAt(hot.x, hot.z, i < 6 ? open : rao)) // exposed 1.5 s, then shielded
    for (let i = 0; i < 4; i++) run.push(sampleAt(hot.x, hot.z, off))
    for (let i = 0; i < 6; i++) run.push(sampleAt(hot.x, hot.z, open)) // never safe
    const cues = cueResponses(run, WARN_DOSE)
    print(`[r3b] cues: ${cues.map(cueText).join(" | ")}`)
    expect(cues.length, "three beam starts = three cues").toBe(3)
    const s1 = run[4] // cue 1: one fixed spot for the whole beam -> 0 s if safe there, else never
    expect(cues[0].seconds, "cue 1 recompute").toBe(s1.shadowed || s1.dose < WARN_DOSE ? 0 : null)
    expect(cues[1].seconds, "cue 2: safe after 6 samples").toBeCloseTo(6 * SAMPLE_DT, 9)
    expect(cues[2].seconds === null, "cue 3: never safe").toBe(true)

    // 2. Pure pass rule.
    const held = (shadowed: boolean, n: number) => {
      const r: TrailSample[] = []
      for (let i = 0; i < n; i++) r.push(sampleAt(hot.x, hot.z, shadowed ? rao : open, true))
      return summarize(r)
    }
    const need = Math.ceil(ASSESS_HOLD_S / SAMPLE_DT)
    expect(ASSESS_HOLD_S < 10, "bar is below the 10 s LAO beam (no hidden RAO requirement)").toBe(true)
    expect(assessPass(held(true, need)), "6 s held from the shadow -> Pass").toBe(true)
    expect(assessResult(held(true, need - 4)), "too short -> short").toBe("short")
    expect(assessResult(held(false, need)), "held in the open -> exposed").toBe("exposed")
    expect(passText("short") !== passText("exposed"), "Try again names what is missing").toBe(true)

    // 3. Live Assess run.
    const interactor = new DefaultLeafInteractor()
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    try {
      main.onPedal()
      await sleep(400)
      main.showDebrief()
      await sleep(400)
      const target = findInteractableByName("AssessButton", undefined, true)
      expect(target, "AssessButton interactable").toBeTruthy()
      await interactor.trigger(target)
      await sleep(400)
      expect(main.mode, "Assess run").toBe("assess")

      await placeUserAt(main, hot.x, hot.z)
      main.onPedal()
      await sleep(600)
      expect(main.state.beamOn, "Assess beam on").toBe(true)
      const shown = {
        field: main.field.sceneObject.enabled,
        ring: main.ring.sceneObject.enabled,
        isodose: main.isodose.sceneObject.enabled,
        edge: main.shadowEdge.sceneObject.enabled,
        coach: main.coachUI.visible,
        tips: main.tips.visible,
        tick: main.audio.isTicking,
      }
      print(`[r3b] during Assess beam: ${JSON.stringify(shown)}`)
      for (const k of Object.keys(shown)) expect((shown as any)[k], `${k} hidden in Assess`).toBe(false)

      main.showDebrief()
      await sleep(400)
      const last = main.recorder.runs[main.recorder.runs.length - 1]
      const sum = summarize(last, { x: main.hand.spotX, z: main.hand.spotZ })
      const want = cueResponses(last, WARN_DOSE).map(cueText)
      print(`[r3b] card: "${main.debrief.lastPassText.replace(/\n/g, " ")}" | ${main.debrief.lastCueTexts.join(" | ")}`)
      expect(main.debrief.lastPassText, "Pass / Try again matches assessResult()").toBe(passText(assessResult(sum)))
      expect(main.debrief.lastCueTexts.join("|"), "cue lines match a recompute").toBe(want.join("|"))
      expect(main.trails.visibleCount > 0, "the Assess trail is revealed").toBe(true)
    } finally {
      main.resetSession()
    }
  }
}
