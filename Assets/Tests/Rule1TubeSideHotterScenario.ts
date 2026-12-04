/**
 * LEAF: rule1_tube_side_hotter — pure maths via Dose.ts (Rule 1: tube side hotter,
 * lobe follows the tube; beam off = 0 everywhere).
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { dose, DoseState, ISO_X, ISO_Z, LOBE_MAX } from "../Scripts/Dose"

const D = 150 // cm from ISO

function st(tubeAngleDeg: number, beamOn: boolean = true): DoseState {
  return { beamOn, mode: "fluoro", tubeAngleDeg }
}

/** dose on the operator side (-z) / dose on the nurse side (+z), both D cm from ISO. */
function operatorOverNurse(angle: number): number {
  const s = st(angle)
  return dose(ISO_X, ISO_Z - D, s) / dose(ISO_X, ISO_Z + D, s)
}

@component
export class Rule1TubeSideHotterScenario extends Scenario {
  async run(): Promise<void> {
    // LAO (+): tube on operator side (-z) -> -z hotter.
    const r30 = operatorOverNurse(30)
    const r60 = operatorOverNurse(60)
    const r90 = operatorOverNurse(90)
    // RAO (-): tube on nurse side (+z) -> +z hotter.
    const rao30 = 1 / operatorOverNurse(-30)
    print(`[rule1] LAO30 tube/det=${r30.toFixed(3)} LAO60=${r60.toFixed(3)} LAO90=${r90.toFixed(3)} RAO30 nurse/op=${rao30.toFixed(3)} LOBE_MAX=${LOBE_MAX}`)

    expect(r30 >= 2, `LAO30 ratio ${r30} >= 2`).toBe(true)
    expect(r60, "LAO60 tube side > detector side").toBeGreaterThan(1)
    expect(r60 > r30, `ratio grows with angle (60:${r60} > 30:${r30})`).toBe(true)
    expect(r90 >= 8, `LAO90 ratio ${r90} >= 8`).toBe(true)
    expect(r90 <= LOBE_MAX + 1e-6, `LAO90 ratio ${r90} <= LOBE_MAX`).toBe(true)
    expect(rao30 >= 2, `RAO30 flips: nurse/op ${rao30} >= 2`).toBe(true)

    // Beam off -> 0 everywhere (grid incl. ISO itself).
    let maxOff = 0
    for (let x = -400; x <= 400; x += 50) {
      for (let z = -500; z <= 300; z += 50) {
        for (const a of [-60, -30, 0, 30, 60, 90]) {
          maxOff = Math.max(maxOff, Math.abs(dose(x, z, st(a, false))))
        }
      }
    }
    print(`[rule1] beamOff max dose=${maxOff}`)
    expect(maxOff).toBe(0)
  }
}
