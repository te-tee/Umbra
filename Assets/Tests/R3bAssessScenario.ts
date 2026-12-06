/**
 * LEAF: r3b_assess — the Assess run proves the lesson transfers.
 * Pure: cueResponses() finds each beam start and the time until you are out of
 * direct scatter (shadowed or below WARN_DOSE), recomputed here from dose();
 * N3 assessResult() = pass (comforted >= COMFORT_MIN_S with the beam off, 0 s hand during beam,
 * >= 70 % of beam time shielded) / handInBeam / short / exposed.
 * Live: the debrief's Assess button starts an Assess run; during its beam nothing
 * dose-related is visible (field, ring, isodose lines, shadow edge, coach card,
 * tooltips, tick) but the red edge warning still fires at the patient; its debrief shows Pass / Try again and cue lines that match a
 * recompute from the recorded samples.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { WARN_DOSE } from "../Scripts/Coach"
import { COMFORT_MIN_S, BEDSIDE_REF, SAMPLE_DT, TrailSample, assessPass, assessResult, cueResponses, sampleAt, summarize } from "../Scripts/Debrief"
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

    // 2. Pure pass rule: comfort samples (beam off, holding), then beam samples.
    const runOf = (comfortS: number, beamHoldS: number, shieldedS: number, openS: number) => {
      const r: TrailSample[] = []
      const n = (sec: number) => Math.round(sec / SAMPLE_DT)
      for (let i = 0; i < n(comfortS); i++) r.push(sampleAt(hot.x, hot.z, off, true))
      for (let i = 0; i < n(beamHoldS); i++) r.push(sampleAt(hot.x, hot.z, rao, true))
      for (let i = 0; i < n(shieldedS); i++) r.push(sampleAt(hot.x, hot.z, rao))
      for (let i = 0; i < n(openS); i++) r.push(sampleAt(hot.x, hot.z, open))
      return summarize(r)
    }
    expect(assessPass(runOf(COMFORT_MIN_S, 0, 8, 2)), "3 s comfort, 0 s beam hold, 80 % shielded -> Pass").toBe(true)
    expect(assessResult(runOf(COMFORT_MIN_S + 2, 0.25, 8, 0)), "any hand in the beam -> handInBeam").toBe("handInBeam")
    expect(assessResult(runOf(COMFORT_MIN_S - 1, 0, 10, 0)), "too little comfort -> short").toBe("short")
    expect(assessResult(runOf(COMFORT_MIN_S, 0, 6, 4)), "60 % shielded -> exposed (strict)").toBe("exposed")
    expect(assessResult(runOf(COMFORT_MIN_S, 0, 7, 3)), "70 % shielded is enough").toBe("pass")
    const texts = ["pass", "handInBeam", "short", "exposed"].map((r) => passText(r as any))
    expect(new Set(texts).size, "each result has its own line").toBe(4)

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
      expect(main.edgeWarn.visible, "N3: red edge warning still shows in Assess (unshielded at the bed)").toBe(true)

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
