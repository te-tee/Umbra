/**
 * LEAF: rule3_shield_shadow — pure maths via Dose.ts (Rule 3: shields only work
 * in their shadow). Inside the wedge behind the shield: >= 80% cut. Outside
 * (beside or in front): exactly unchanged.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { BeamMode, dose, DoseState, inShadow, ISO_X, ISO_Z, SHIELD_TRANSMISSION, ShieldSegment } from "../Scripts/Dose"

const HALF_W = 40

/** Shield centred d cm from ISO along bearing thetaDeg, perpendicular to the ISO->centre line. */
function shieldAt(d: number, thetaDeg: number): ShieldSegment {
  const th = (thetaDeg * Math.PI) / 180
  const ux = Math.cos(th), uz = Math.sin(th)
  const nx = -uz, nz = ux
  const cx = ISO_X + d * ux, cz = ISO_Z + d * uz
  return { ax: cx - HALF_W * nx, az: cz - HALF_W * nz, bx: cx + HALF_W * nx, bz: cz + HALF_W * nz }
}

function point(r: number, bearingRad: number): [number, number] {
  return [ISO_X + r * Math.cos(bearingRad), ISO_Z + r * Math.sin(bearingRad)]
}

@component
export class Rule3ShieldShadowScenario extends Scenario {
  async run(): Promise<void> {
    let nIn = 0, nOut = 0
    let worstInRatio = 0 // max shielded/unshielded inside (want <= 0.2)
    let worstOutDiff = 0 // max |shielded - unshielded| outside (want 0)
    const tubes = [30, -30, 15, -60]
    const modes: BeamMode[] = ["fluoro", "cine"]
    const distances = [60, 100, 150]
    const bearings = [90, -90, 45, 135, -120, 0, 180] // +z nurse side, -z operator side, diagonals

    for (const d of distances) {
      for (const bDeg of bearings) {
        const seg = shieldAt(d, bDeg)
        const b = (bDeg * Math.PI) / 180
        const halfAng = Math.atan(HALF_W / d)
        for (const tube of tubes) {
          for (const mode of modes) {
            const bare: DoseState = { beamOn: true, mode, tubeAngleDeg: tube }
            const shielded: DoseState = { beamOn: true, mode, tubeAngleDeg: tube, shields: [seg] }
            // Inside the shadow wedge: angular offset < 0.8 half-angle, beyond the shield.
            for (const f of [-0.8, -0.4, 0, 0.4, 0.8]) {
              const a = f * halfAng
              for (const k of [1.2, 2, 3]) {
                const r = (d / Math.cos(a)) * k
                const [x, z] = point(r, b + a)
                const ratio = dose(x, z, shielded) / dose(x, z, bare)
                worstInRatio = Math.max(worstInRatio, ratio)
                nIn++
                if (!inShadow(x, z, [seg]) || ratio > 0.2) {
                  expect(false, `IN wedge d=${d} b=${bDeg} tube=${tube} ${mode} (${x.toFixed(1)},${z.toFixed(1)}) inShadow=${inShadow(x, z, [seg])} ratio=${ratio}`).toBe(true)
                }
              }
            }
            // Outside: beside the wedge (offset >= 1.4 half-angle) at the same radii...
            const outside: [number, number][] = []
            for (const f of [-3, -2, -1.4, 1.4, 2, 3]) {
              for (const k of [1.2, 2.5]) outside.push(point(d * k, b + f * halfAng))
            }
            // ...and in front of the shield (between ISO and the shield).
            for (const f of [-0.8, 0, 0.8]) {
              const a = f * halfAng
              for (const k of [0.4, 0.8]) outside.push(point((d / Math.cos(a)) * k, b + a))
            }
            for (const [x, z] of outside) {
              const diff = Math.abs(dose(x, z, shielded) - dose(x, z, bare))
              worstOutDiff = Math.max(worstOutDiff, diff)
              nOut++
              if (inShadow(x, z, [seg]) || diff > 1e-9) {
                expect(false, `OUT d=${d} b=${bDeg} tube=${tube} ${mode} (${x.toFixed(1)},${z.toFixed(1)}) inShadow=${inShadow(x, z, [seg])} diff=${diff}`).toBe(true)
              }
            }
          }
        }
      }
    }
    print(`[rule3] inside samples=${nIn} worst shielded/bare=${worstInRatio.toFixed(4)} (cut ${(100 * (1 - worstInRatio)).toFixed(1)}%), SHIELD_TRANSMISSION=${SHIELD_TRANSMISSION}`)
    print(`[rule3] outside samples=${nOut} worst |diff|=${worstOutDiff}`)
    expect(nIn >= 20, `inside samples ${nIn} >= 20`).toBe(true)
    expect(nOut >= 20, `outside samples ${nOut} >= 20`).toBe(true)
    expect(worstInRatio <= 0.2, `worst inside ratio ${worstInRatio} <= 0.2`).toBe(true)
    expect(worstOutDiff <= 1e-9, `worst outside diff ${worstOutDiff} <= 1e-9`).toBe(true)
  }
}
