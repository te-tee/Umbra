/**
 * LEAF: n2_finish — the session can end, and Assess feedback is fair.
 * Pure: sessionSummary() counts runs per mode, the lowest share, the best comfort
 * time (N3: only runs with 0 s hand during beam) and whether any Assess passed.
 * Live: a comforted run -> debrief with no tip line (N3 removed the RAO tip); Finish -> summary card (debrief, coach and trails gone, notes listed); Start over
 * -> intro card, runs and notes cleared.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { SAMPLE_DT, TrailSample, sampleAt, sessionSummary, summarize } from "../Scripts/Debrief"
import { bestHandText } from "../Scripts/FinishUI"
import { DoseState } from "../Scripts/Dose"
import { getMain } from "./UmbraTestUtils"

function seconds(n: number): number {
  return Math.round(n / SAMPLE_DT)
}

@component
export class N2FinishScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const hx = main.hand.spotX
    const hz = main.hand.spotZ
    const lao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: 30, shields: [] }
    const rao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30, shields: [] }

    // ---- pure ----
    const off: DoseState = { ...lao, beamOn: false }
    const run = (comfortS: number, laoHold: boolean): TrailSample[] => {
      const out: TrailSample[] = []
      for (let i = 0; i < seconds(comfortS); i++) out.push(sampleAt(hx, hz, off, true))
      for (let i = 0; i < seconds(9); i++) out.push(sampleAt(hx, hz + 120, lao, laoHold))
      for (let i = 0; i < seconds(10); i++) out.push(sampleAt(hx, hz + 120, rao, false))
      return out
    }
    const a = summarize(run(4, false))
    const b = summarize(run(8, true)) // longer comfort, but held into the beam: does not count
    const s = sessionSummary([a, b], ["learn", "assess"])
    print(`[n2] session: runs=${s.runs} learn=${s.learnRuns} assess=${s.assessRuns} best=${s.bestShare} pass=${s.assessPassed} comfort=${s.bestComfortSeconds}`)
    expect(s.runs === 2 && s.learnRuns === 1 && s.assessRuns === 1, "runs per mode").toBe(true)
    expect(s.bestShare, "lowest share").toBe(Math.min(a.share, b.share))
    expect(s.bestComfortSeconds, "best comfort = longest with 0 s hand during beam").toBeCloseTo(4, 9)
    expect(s.assessPassed, "the Assess run held the hand in the beam -> not passed").toBe(false)
    expect(bestHandText(s), "finish line").toBe("Best comfort between runs: 4 s")
    expect(bestHandText(sessionSummary([b], ["learn"])), "only beam holds -> never").toBe("Comforted between runs: never")
    expect(sessionSummary([a], ["learn"]).assessPassed, "no Assess yet -> null").toBe(null)

    // ---- live ----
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
      // A recorded comforted run (fed straight to the recorder, like m4_debrief_maths).
      main.recorder.start()
      for (const smp of run(4, false)) main.recorder.runs[main.recorder.runs.length - 1].push(smp)
      main.notesUI.submit("Stay behind the shield for RAO", "chip")
      const w = main.rack.worn // fully gowned, so the gear line is empty and the tip line shows
      w.apron = true
      w.collar = true
      w.glasses = true
      w.badge = true
      main.showDebrief()
      await sleep(400)
      print(`[n2] gear: "${main.debrief.lastGearText}" ring: ${JSON.stringify(main.debrief.lastStats[1])}`)
      expect(main.debrief.lastGearText, "fully gowned").toBe("")
      expect(main.debrief.lastStats[1].sub, "comforted run: no hand in the beam").toBe("Hand during beam: 0 s ✓")

      await press("FinishButton")
      print(`[n2] finish: ${JSON.stringify(main.finish.lastLines)}`)
      expect(main.finish.visible, "Finish -> summary card").toBe(true)
      expect(main.debrief.visible, "debrief closed").toBe(false)
      expect(main.coachUI.visible, "no coach behind the summary").toBe(false)
      expect(main.trails.visibleCount, "trails hidden").toBe(0)
      expect(main.finish.lastLines[0].indexOf("1 run") === 0, "headline counts runs").toBe(true)
      expect(main.finish.lastLines.join("|").indexOf("Stay behind the shield for RAO") >= 0, "notes listed").toBe(true)

      await press("StartOverButton")
      expect(main.finish.visible, "summary closed").toBe(false)
      expect(main.intro.card.visible, "back to the intro").toBe(true)
      expect(main.started, "session not started").toBe(false)
      expect(main.recorder.runs.length, "runs cleared").toBe(0)
      expect(main.notes.count, "notes cleared for the next person").toBe(0)
    } finally {
      main.resetSession()
    }
  }
}
