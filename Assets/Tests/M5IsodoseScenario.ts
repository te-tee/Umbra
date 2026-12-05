/**
 * LEAF: m5_isodose_lines — dose() on each isodose radius equals the line's
 * level; no line with the beam off or in a shield's shadow; lines are lit only
 * while the beam is on.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DoseState, ISODOSE_LEVELS, ISO_X, ISO_Z, dose, isodoseRadius } from "../Scripts/Dose"
import { getMain } from "./UmbraTestUtils"

@component
export class M5IsodoseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const state: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30 }
    let checked = 0
    for (const level of ISODOSE_LEVELS) {
      for (let deg = 0; deg < 360; deg += 15) {
        const a = (deg * Math.PI) / 180
        const r = isodoseRadius(a, level, state)
        if (r === null) continue
        expect(dose(ISO_X + Math.cos(a) * r, ISO_Z + Math.sin(a) * r, state), `dose on ${level}x line at ${deg} deg`).toBeCloseTo(level, 6)
        checked++
      }
    }
    print(`[isodose] ${checked} points checked`)
    expect(checked, "points checked").toBeGreaterThan(20)

    const south = Math.PI / 2 // toward the nurse side
    expect(isodoseRadius(south, 2, { beamOn: false, mode: "cine", tubeAngleDeg: -30 }) === null, "no line with beam off").toBe(true)
    const shield = [{ ax: ISO_X - 60, az: ISO_Z + 70, bx: ISO_X + 60, bz: ISO_Z + 70 }]
    expect(isodoseRadius(south, 2, { beamOn: true, mode: "cine", tubeAngleDeg: -30, shields: shield }) === null, "no line in shadow").toBe(true)

    try {
      expect(main.isodose.litSegments[0], "no lines before the beam").toBe(0)
      main.startCase()
      main.onPedal()
      await sleep(1500)
      print(`[isodose] lit segments 2x=${main.isodose.litSegments[0]} 4x=${main.isodose.litSegments[1]}`)
      expect(main.isodose.litSegments[0], "2x line lit during the beam").toBeGreaterThan(0)
    } finally {
      main.resetSession()
    }
  }
}
