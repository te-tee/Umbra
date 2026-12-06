/**
 * LEAF: r2_debrief_verdict — the debrief tells you what happened and what to fix.
 * Pure: share = your total / the total standing unshielded at the bed, recomputed
 * from dose(); four runs give the four verdicts (stood back alone -> aloneLow at a
 * few %, stood at the bed alone -> aloneHigh; N3: held the hand during a beam ->
 * handInBeam, comforted with the beam off then shielded -> comforted, comforted
 * then stayed unshielded -> comfortedExposed). Live: the debrief's
 * "Learn again" button starts a Learn (coached) run, "Assess" an Assess run.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { CASE_STEPS } from "../Scripts/CaseState"
import { BEDSIDE_REF, LOW_SHARE, SAMPLE_DT, TrailSample, sampleAt, summarize, verdict } from "../Scripts/Debrief"
import { DoseState, ISO_X, ISO_Z, ShieldSegment, dose } from "../Scripts/Dose"
import { fmt, getMain } from "./UmbraTestUtils"

/** One whole case (every step's beam seconds) standing still at (x, z), holding the hand for `holdSteps`; comfortS = beam-off hold first. */
function caseAt(x: number, z: number, shields: ShieldSegment[], holdSteps: number[] = [], comfortS: number = 0): TrailSample[] {
  const out: TrailSample[] = []
  const offSt: DoseState = { beamOn: false, mode: "fluoro", tubeAngleDeg: 15, shields }
  for (let k = 0; k < Math.round(comfortS / SAMPLE_DT); k++) out.push(sampleAt(x, z, offSt, true))
  CASE_STEPS.forEach((step, i) => {
    const st: DoseState = { beamOn: true, mode: step.mode, tubeAngleDeg: step.angleDeg, shields }
    const n = Math.round(step.beamSeconds / SAMPLE_DT)
    for (let k = 0; k < n; k++) out.push(sampleAt(x, z, st, holdSteps.indexOf(i) >= 0))
  })
  return out
}

@component
export class R2DebriefVerdictScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    expect(main.hand.spotX, "reference = the hand spot (x)").toBe(BEDSIDE_REF.x)
    expect(main.hand.spotZ, "reference = the hand spot (z)").toBe(BEDSIDE_REF.z)

    // 1. Standing well back, alone: a few % of the bedside dose -> aloneLow.
    const back = summarize(caseAt(0, 100, []))
    let ref = 0
    for (const step of CASE_STEPS) {
      ref += dose(BEDSIDE_REF.x, BEDSIDE_REF.z, { beamOn: true, mode: step.mode, tubeAngleDeg: step.angleDeg }) * step.beamSeconds
    }
    print(`[r2] back: share=${fmt(back.share)} ref=${fmt(back.refTotal, 1)} (recomputed ${fmt(ref, 1)}) -> ${verdict(back)}`)
    expect(Math.abs(back.refTotal / ref - 1) < 0.02, "refTotal = dose() at the bed through the case").toBe(true)
    expect(back.share, "share = total / refTotal").toBeCloseTo(back.total / back.refTotal, 9)
    expect(back.share <= LOW_SHARE, "standing back is low").toBe(true)
    expect(verdict(back)).toBe("aloneLow")

    // 2. At the bed, alone and unshielded -> aloneHigh (share ~100%).
    const bed = summarize(caseAt(BEDSIDE_REF.x, BEDSIDE_REF.z, []))
    print(`[r2] bed: share=${fmt(bed.share)} -> ${verdict(bed)}`)
    expect(bed.share, "standing at the reference = 100%").toBeCloseTo(1, 6)
    expect(verdict(bed)).toBe("aloneHigh")

    // 3. Holding the hand during LAO + RAO beams -> handInBeam (even with a shield).
    const midX = (ISO_X + BEDSIDE_REF.x) / 2
    const midZ = (ISO_Z + BEDSIDE_REF.z) / 2
    const shield: ShieldSegment = { ax: midX - 40, az: midZ, bx: midX + 40, bz: midZ }
    expect(verdict(summarize(caseAt(BEDSIDE_REF.x, BEDSIDE_REF.z, [], [1, 2])))).toBe("handInBeam")
    expect(verdict(summarize(caseAt(BEDSIDE_REF.x, BEDSIDE_REF.z, [shield], [1, 2], 4))), "a shield does not make a beam hold right").toBe("handInBeam")

    // 4. Comforted 4 s with the beam off, shielded for every beam -> comforted.
    const good = summarize(caseAt(BEDSIDE_REF.x, BEDSIDE_REF.z, [shield], [], 4))
    print(`[r2] comforted: share=${fmt(good.share)} comfort=${good.comfortSeconds}s handBeam=${good.handBeamSeconds}s -> ${verdict(good)}`)
    expect(verdict(good)).toBe("comforted")

    // 4b. Comforted, then stayed at the bed unshielded -> comfortedExposed.
    expect(verdict(summarize(caseAt(BEDSIDE_REF.x, BEDSIDE_REF.z, [], [], 4)))).toBe("comfortedExposed")

    // 5. Live: debrief buttons pick a coached or an uncoached retry.
    const interactor = new DefaultLeafInteractor()
    const press = async (name: string) => {
      const target = findInteractableByName(name, undefined, true)
      expect(target, `${name} interactable`).toBeTruthy()
      await interactor.trigger(target)
      await sleep(400)
    }
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    try {
      main.onPedal()
      await sleep(500)
      main.showDebrief()
      await sleep(400)
      print(`[r2] card: "${main.debrief.lastVerdictText.replace(/\n/g, " ")}" | ${main.debrief.lastNextText.replace(/\n/g, " ")}`)
      expect(main.debrief.lastVerdictText.length > 0 && main.debrief.lastNextText.length > 0, "verdict + next line shown").toBe(true)
      await press("AssessButton")
      expect(main.mode, "Assess button -> Assess run").toBe("assess")
      expect(main.coached, "Assess is not coached").toBe(false)
      main.onPedal()
      await sleep(500)
      main.showDebrief()
      await sleep(400)
      await press("RetryButton")
      expect(main.mode, "Learn again -> Learn run").toBe("learn")
      expect(main.coached, "Learn is coached").toBe(true)
      expect(main.debrief.visible, "debrief closed").toBe(false)
    } finally {
      main.resetSession()
    }
  }
}
