/**
 * LEAF: r2_you_chip — the coach card's "you" chip matches dose(). Pure: beam off ->
 * ready; unshielded in RAO cine -> exposed with doseLevel(dose()); unshielded
 * below the coach's warning level -> low (chip and coach agree); a shield
 * between you and the source -> covered (dose x0.1 <= half). Live: the chip
 * text and main.you follow youChip() recomputed at the user's position, out of
 * and in the shield's shadow.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { nextFrame, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { youChipText } from "../Scripts/CoachUI"
import { DoseState, ISO_X, ISO_Z, dose, doseLevel, inShadow, youChip } from "../Scripts/Dose"
import { WARN_DOSE } from "../Scripts/Coach"
import { fmt, getMain, placeUserAt } from "./UmbraTestUtils"

@component
export class R2YouChipScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const ux = -20
    const uz = -40
    const rao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30, shields: [] }

    // 1. Pure rules.
    expect(youChip(ux, uz, { ...rao, beamOn: false }, WARN_DOSE).state, "beam off -> ready").toBe("ready")
    expect(dose(ux, uz, rao) >= WARN_DOSE, "test spot is above the warning level").toBe(true)
    const open = youChip(ux, uz, rao, WARN_DOSE)
    expect(open.state, "unshielded -> exposed").toBe("exposed")
    expect(Math.abs(open.level - doseLevel(dose(ux, uz, rao))) < 1e-9, "exposed level = doseLevel(dose())").toBe(true)
    const midX = (ISO_X + ux) / 2
    const midZ = (ISO_Z + uz) / 2
    const shielded: DoseState = { ...rao, shields: [{ ax: midX - 40, az: midZ, bx: midX + 40, bz: midZ }] }
    expect(dose(ux, uz, shielded) <= 0.5 * dose(ux, uz, rao), "shadow halves the dose or better").toBe(true)
    expect(youChip(ux, uz, shielded, WARN_DOSE).state, "in the shadow -> covered").toBe("covered")
    const far = 400 // cm out on the nurse's side: below the warning level
    expect(dose(ux, far, rao) < WARN_DOSE, "far point is below the warning level").toBe(true)
    expect(youChip(ux, far, rao, WARN_DOSE).state, "unshielded but low -> low").toBe("low")

    // 2. Live: chip follows youChip() at the user's position.
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    const st = main.state
    const shieldT = main.shield.sceneObject.getTransform()
    const shieldHome = shieldT.getLocalPosition()
    try {
      st.phase = "beam"
      st.stepIndex = 2
      st.beamOn = true
      st.mode = "cine"
      st.tubeAngleDeg = -30
      st.beamElapsed = 0
      const checkLive = async (want: string) => {
        await nextFrame()
        await nextFrame()
        const u = main.userLocalPosition()
        const recompute = youChip(u.x, u.z, st, WARN_DOSE)
        print(`[r2] user=(${fmt(u.x, 1)},${fmt(u.z, 1)}) shadow=${inShadow(u.x, u.z, st.shields)} chip="${main.coachUI.youText}" main=${main.you.state} recompute=${recompute.state} level=${fmt(recompute.level)}`)
        expect(main.you.state, "main.you matches youChip()").toBe(recompute.state)
        expect(main.coachUI.youText, "chip text matches youChip()").toBe(youChipText(recompute))
        expect(recompute.state, "expected state").toBe(want)
      }

      shieldT.setLocalPosition(new vec3(260, shieldHome.y, 120)) // well away
      await placeUserAt(main, ux, uz)
      await checkLive("exposed")

      shieldT.setLocalPosition(new vec3(midX, shieldHome.y, midZ)) // between source and user
      await checkLive("covered")
    } finally {
      shieldT.setLocalPosition(shieldHome)
      main.resetSession()
    }
  }
}
