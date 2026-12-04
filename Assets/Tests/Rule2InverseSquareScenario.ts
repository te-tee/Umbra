/**
 * LEAF: rule2_inverse_square — pure maths via Dose.ts (Rule 2: inverse square
 * beyond R_MIN; cine = CINE_FACTOR x fluoro).
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { CINE_FACTOR, dose, DoseState, ISO_X, ISO_Z } from "../Scripts/Dose"

@component
export class Rule2InverseSquareScenario extends Scenario {
  async run(): Promise<void> {
    let minR = Infinity
    let maxR = -Infinity
    let n = 0
    for (const tube of [-60, -30, 0, 30, 60, 90]) {
      for (const mode of ["fluoro", "cine"] as const) {
        const s: DoseState = { beamOn: true, mode, tubeAngleDeg: tube }
        for (let dirDeg = 0; dirDeg < 360; dirDeg += 45) {
          const ux = Math.cos((dirDeg * Math.PI) / 180)
          const uz = Math.sin((dirDeg * Math.PI) / 180)
          const d100 = dose(ISO_X + 100 * ux, ISO_Z + 100 * uz, s)
          const d200 = dose(ISO_X + 200 * ux, ISO_Z + 200 * uz, s)
          const r = d200 / d100
          minR = Math.min(minR, r)
          maxR = Math.max(maxR, r)
          n++
          expect(r, `tube=${tube} ${mode} dir=${dirDeg}: d200/d100`).toBeWithinRange(0.23, 0.27)
        }
      }
    }
    print(`[rule2] inverse-square d200/d100 over ${n} cases: min=${minR.toFixed(4)} max=${maxR.toFixed(4)}`)

    // Cine / fluoro at the same points.
    let cMin = Infinity
    let cMax = -Infinity
    for (const tube of [-30, 30, 60]) {
      for (const [x, z] of [[ISO_X, ISO_Z + 150], [ISO_X + 120, ISO_Z - 80], [ISO_X - 200, ISO_Z]]) {
        const f = dose(x, z, { beamOn: true, mode: "fluoro", tubeAngleDeg: tube })
        const c = dose(x, z, { beamOn: true, mode: "cine", tubeAngleDeg: tube })
        const ratio = c / f
        cMin = Math.min(cMin, ratio)
        cMax = Math.max(cMax, ratio)
        expect(ratio, `cine/fluoro at (${x},${z}) tube=${tube}`).toBeCloseTo(CINE_FACTOR, 6)
      }
    }
    print(`[rule2] cine/fluoro min=${cMin.toFixed(6)} max=${cMax.toFixed(6)} CINE_FACTOR=${CINE_FACTOR}`)
    expect(cMin >= 3, `cine/fluoro ${cMin} >= 3`).toBe(true)
  }
}
