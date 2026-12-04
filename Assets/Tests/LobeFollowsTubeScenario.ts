/**
 * LEAF: lobe_follows_tube — pure maths + CaseState only. For each CASE_STEPS
 * angle the hot lobe is on the tube side; the case timeline runs
 * Fluoro -> LAO -> RAO cine with a ~3 s countdown before RAO and ends 'done'.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { CASE_STEPS, CaseState } from "../Scripts/CaseState"
import { dose, ISO_X, ISO_Z } from "../Scripts/Dose"

const D = 150
const DT = 1 / 30

@component
export class LobeFollowsTubeScenario extends Scenario {
  async run(): Promise<void> {
    // Part 1: lobe side per step.
    for (const s of CASE_STEPS) {
      const st = { beamOn: true, mode: s.mode, tubeAngleDeg: s.angleDeg }
      const op = dose(ISO_X, ISO_Z - D, st)
      const nurse = dose(ISO_X, ISO_Z + D, st)
      print(`[lobe] ${s.label} angle=${s.angleDeg} ${s.mode}: operator=${op.toFixed(4)} nurse=${nurse.toFixed(4)} op/nurse=${(op / nurse).toFixed(3)}`)
      if (s.angleDeg > 0) {
        expect(op > nurse, `${s.label} (LAO ${s.angleDeg}) operator side hotter`).toBe(true)
        if (s.angleDeg >= 30) expect(op / nurse >= 2, `${s.label} op/nurse ${op / nurse} >= 2`).toBe(true)
      } else {
        expect(nurse / op >= 2, `${s.label} (RAO) nurse/op ${nurse / op} >= 2`).toBe(true)
      }
    }

    // Part 2: CaseState timeline, simulated dt.
    const cs = new CaseState()
    expect(cs.phase).toBe("ready")
    expect(cs.pedalReady).toBe(true)
    const fired: string[] = []
    for (let i = 0; i < CASE_STEPS.length; i++) {
      expect(cs.phase, `step ${i} starts ready`).toBe("ready")
      expect(cs.stepIndex).toBe(i)
      expect(cs.pressPedal(), `pressPedal starts step ${i}`).toBe(true)
      expect(cs.pressPedal(), `second press ignored during step ${i}`).toBe(false)
      const s = CASE_STEPS[i]
      if (s.countdownSeconds > 0) {
        expect(cs.phase, `${s.label} goes through countdown`).toBe("countdown")
        expect(cs.beamOn, `${s.label} beam off during countdown`).toBe(false)
        let t = 0
        let ev: string | null = null
        while (ev !== "beamStart" && t < 10) {
          ev = cs.tick(DT)
          t += DT
          if (ev !== "beamStart") expect(cs.beamOn, "beam stays off during countdown").toBe(false)
        }
        print(`[lobe] ${s.label} countdown took ${t.toFixed(3)} s (spec ${s.countdownSeconds})`)
        expect(Math.abs(t - s.countdownSeconds) <= 2 * DT, `countdown ${t} ~ ${s.countdownSeconds}`).toBe(true)
      }
      expect(cs.phase).toBe("beam")
      expect(cs.beamOn).toBe(true)
      expect(cs.mode, `${s.label} mode`).toBe(s.mode)
      expect(cs.tubeAngleDeg, `${s.label} angle`).toBe(s.angleDeg)
      if (s.label !== "Fluoro") expect(cs.mode, `${s.label} is cine`).toBe("cine")
      fired.push(`${s.label}:${cs.mode}:${cs.tubeAngleDeg}`)
      let t = 0
      let ev: string | null = null
      while (ev !== "beamEnd" && ev !== "caseEnd" && t < 20) {
        ev = cs.tick(DT)
        t += DT
      }
      print(`[lobe] ${s.label} beam lasted ${t.toFixed(3)} s, event=${ev}`)
      expect(Math.abs(t - s.beamSeconds) <= 2 * DT, `beam ${t} ~ ${s.beamSeconds}`).toBe(true)
      expect(cs.beamOn).toBe(false)
    }
    print(`[lobe] order=${fired.join(" -> ")} final phase=${cs.phase}`)
    expect(fired.join(","), "step order").toBe("Fluoro:fluoro:15,LAO:cine:30,RAO cine:cine:-30")
    expect(cs.phase).toBe("done")
    expect(cs.pressPedal(), "pedal ignored when done").toBe(false)
  }
}
