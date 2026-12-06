/**
 * LEAF: p2_field_signature — Polish 2 (scatter signature visual).
 * 1. The glow fades in from the threshold: no brightness step, brighter with level.
 * 2. When the beam fires, a ripple ring sits at the expected radius and dies out.
 * 3. The ripple stays dark in the shield's shadow (the shadow is a gap in the ring).
 * 4. Specks rise only from hot floor while the beam is on.
 * Ends with the fluoro beam on (~10 s left) so a screenshot can follow.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DoseState, ISO_X, ISO_Z, inShadow } from "../Scripts/Dose"
import { RIPPLE_S, RIPPLE_SPEED_CM_S, fieldColor, fieldPointColor, rippleAt } from "../Scripts/FloorField"
import { SPAWN_MIN_LEVEL } from "../Scripts/FloorSpecks"
import { getMain } from "./UmbraTestUtils"

const sum = (c: number[]) => c[0] + c[1] + c[2]

@component
export class P2FieldSignatureScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    await sleep(300)

    // 1. Continuous edge.
    print(`[p2] edge: c(0.001)=${sum(fieldColor(0.001)).toFixed(4)} c(0.02)=${sum(fieldColor(0.02)).toFixed(4)} c(0.15)=${sum(fieldColor(0.15)).toFixed(3)}`)
    expect(sum(fieldColor(0)), "level 0 is black").toBe(0)
    expect(sum(fieldColor(0.001)) < 0.01, "no step just above the threshold").toBe(true)
    let prev = 0
    let maxJump = 0
    for (let l = 0.01; l <= 1.0001; l += 0.01) {
      const b = sum(fieldColor(l))
      expect(b >= prev - 1e-6, `brightness rises with level (${l.toFixed(2)})`).toBe(true)
      maxJump = Math.max(maxJump, b - prev)
      prev = b
    }
    print(`[p2] max brightness jump per 0.01 level = ${maxJump.toFixed(4)}`)
    expect(maxJump < 0.12, "smooth ramp").toBe(true)

    // 2. Ripple ring at the expected radius.
    const t = 0.4
    const R = RIPPLE_SPEED_CM_S * t
    const peak = rippleAt(R, t)
    print(`[p2] ripple t=${t}: R=${R} peak=${peak.toFixed(3)} in=${rippleAt(R - 70, t).toFixed(3)} out=${rippleAt(R + 70, t).toFixed(3)}`)
    expect(peak > 0.25, "ripple visible at its front").toBe(true)
    expect(rippleAt(R - 70, t) < peak * 0.1 && rippleAt(R + 70, t) < peak * 0.1, "ripple is a thin ring").toBe(true)
    expect(rippleAt(R, RIPPLE_S + 0.05), "ripple gone after its life").toBe(0)

    // 3. Ripple dark in the shield's shadow.
    const shields = main.state.shields
    expect(!!shields && shields.length > 0, "shield present").toBe(true)
    let px = 0, pz = 0, pr = 0
    for (let r = 80; r <= 260 && pr === 0; r += 10) {
      for (let a = 0; a < 360; a += 3) {
        const x = ISO_X + r * Math.cos((a * Math.PI) / 180)
        const z = ISO_Z + r * Math.sin((a * Math.PI) / 180)
        if (inShadow(x, z, shields)) {
          px = x; pz = z; pr = r
          break
        }
      }
    }
    expect(pr > 0, "found a floor point in the shield's shadow").toBe(true)
    const ts = pr / RIPPLE_SPEED_CM_S
    const shown: DoseState = { beamOn: true, mode: "fluoro", tubeAngleDeg: 15, shields }
    const open: DoseState = { ...shown, shields: [] }
    const shaded = sum(fieldPointColor(px, pz, shown, 1, ts))
    const unshaded = sum(fieldPointColor(px, pz, open, 1, ts))
    print(`[p2] shadow point (${px.toFixed(0)}, ${pz.toFixed(0)}) r=${pr} at t=${ts.toFixed(2)}: shaded=${shaded.toFixed(3)} unshaded=${unshaded.toFixed(3)}`)
    expect(shaded < unshaded * 0.4, "ripple gap in the shield's shadow").toBe(true)

    // 4. Live: specks from hot floor only.
    main.onPedal()
    await sleep(1500)
    expect(main.state.beamOn, "beam on").toBe(true)
    const live = main.specks.live
    const minLevel = live.reduce((m, s) => Math.min(m, s.spawnLevel), 1)
    const maxAge = live.reduce((m, s) => Math.max(m, s.age), 0)
    print(`[p2] specks live=${live.length} minSpawnLevel=${minLevel.toFixed(2)} maxAge=${maxAge.toFixed(2)}`)
    expect(live.length > 5, "specks rising while the beam is on").toBe(true)
    expect(minLevel >= SPAWN_MIN_LEVEL, "specks only from hot floor").toBe(true)
    expect(live.every((s) => s.y > main.floorY && s.y < main.floorY + 80), "specks stay low above the floor").toBe(true)
    // Beam left on for the screenshot.
  }
}
