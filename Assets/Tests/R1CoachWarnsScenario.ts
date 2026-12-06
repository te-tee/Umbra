/**
 * LEAF: r1_coach_warns — the training coach. Pure rules: unshielded in RAO cine at
 * the hand spot -> exposure warning with a step count that matches dose() +
 * inverse square; behind the shield -> no warning, "good"; N3: holding the hand with
 * the beam on (even shielded) -> "Beam on: let go"; beam off -> "comfort them now"; in RAO (tube on the nurse's side) never "stay near the
 * patient"; the uncoached retry gets warnings only. Then in the
 * running Lens: the panel shows "Direct scatter!" when the warning is on.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { nextFrame, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { CoachInput, MAX_STEPS, SAFE_DOSE, STEP_CM, WARN_DOSE, coach } from "../Scripts/Coach"
import { DoseState, ISO_X, ISO_Z, ShieldSegment, dose } from "../Scripts/Dose"
import { fmt, getMain, placeUserAt } from "./UmbraTestUtils"

@component
export class R1CoachWarnsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const hx = main.hand.spotX
    const hz = main.hand.spotZ
    const rao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30, shields: [] }
    const base: CoachInput = { state: rao, phase: "beam", running: true, userX: hx, userZ: hz, handActive: false, holding: false, swinging: false, coached: true }

    // 1. Unshielded at the hand spot in RAO cine: warn, steps from inverse square.
    const here = dose(hx, hz, rao)
    const a = coach(base)
    const r = Math.sqrt((hx - ISO_X) * (hx - ISO_X) + (hz - ISO_Z) * (hz - ISO_Z))
    const expectSteps = Math.max(1, Math.ceil((r * Math.sqrt(here / SAFE_DOSE) - r) / STEP_CM))
    print(`[coach] spot=(${hx},${hz}) dose=${fmt(here)} r=${fmt(r, 1)} -> ${a.id} steps=${a.steps} (expect ${expectSteps})`)
    expect(here >= WARN_DOSE, "hand spot is hot in RAO cine").toBe(true)
    expect(a.warn, "warning when unshielded").toBe(true)
    if (expectSteps <= MAX_STEPS) {
      expect(a.id).toBe("warnStepBack")
      expect(a.steps, "steps match dose() + inverse square").toBe(expectSteps)
      const after = dose(hx + ((hx - ISO_X) / r) * a.steps * STEP_CM, hz + ((hz - ISO_Z) / r) * a.steps * STEP_CM, rao)
      expect(after <= SAFE_DOSE + 1e-6, `after ${a.steps} steps dose ${fmt(after)} <= ${SAFE_DOSE}`).toBe(true)
    } else {
      expect(a.id).toBe("warnShield")
    }

    // 2. Shield across the line from the source: no warning, "good".
    const midX = (ISO_X + hx) / 2
    const midZ = (ISO_Z + hz) / 2
    const shield: ShieldSegment = { ax: midX - 40, az: midZ, bx: midX + 40, bz: midZ }
    const b = coach({ ...base, state: { ...rao, shields: [shield] } })
    expect(b.warn, "no warning in the shadow").toBe(false)
    expect(b.id).toBe("goodShadow")

    // 3. N3: holding the hand with the beam on is always the warning, shielded or not.
    expect(coach({ ...base, holding: true }).id).toBe("beamLetGo")
    expect(coach({ ...base, holding: true }).warn).toBe(true)
    expect(coach({ ...base, state: { ...rao, shields: [shield] }, holding: true }).id, "shielded hold is still wrong").toBe("beamLetGo")
    expect(coach({ ...base, edgeWarning: true, coached: false }).id, "edge warning -> let go, every run").toBe("beamLetGo")
    const care: DoseState = { beamOn: false, mode: "fluoro", tubeAngleDeg: 15, shields: [] }
    expect(coach({ ...base, state: care, phase: "ready", handActive: true }).id, "care pause: comfort now").toBe("comfortNow")
    expect(coach({ ...base, state: care, phase: "ready", handActive: true, holding: true }).id, "holding between runs: good").toBe("goodComfort")
    expect(coach({ ...base, state: { ...care, tubeAngleDeg: 30 }, phase: "countdown", handActive: true, holding: true }).id, "LAO countdown: let go").toBe("letGoCountdown")

    // 3b. RAO puts the tube on the nurse's side: never "stay near the patient" then.
    const farX = hx + ((hx - ISO_X) / r) * 400
    const farZ = hz + ((hz - ISO_Z) / r) * 400
    expect(dose(farX, farZ, rao) < WARN_DOSE, "far point is below the warning").toBe(true)
    expect(coach({ ...base, userX: farX, userZ: farZ, handActive: true }).id, "RAO beam, hand asked: keep your distance").toBe("keepBack")
    expect(coach({ ...base, userX: farX, userZ: farZ }).id, "RAO: keep your distance").toBe("keepBack")
    const lao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: 30, shields: [] }
    expect(coach({ ...base, state: lao, userX: farX, userZ: farZ, handActive: true }).id, "LAO beam: no comfort prompt").toBe("lowHere")
    expect(coach({ ...base, state: lao, userX: farX, userZ: farZ }).id, "LAO: low scatter here").toBe("lowHere")

    // 4. Uncoached retry: warning stays, instructions go.
    expect(coach({ ...base, coached: false }).warn, "retry still warns").toBe(true)
    const off: DoseState = { beamOn: false, mode: "fluoro", tubeAngleDeg: 15, shields: [] }
    expect(coach({ ...base, state: off, phase: "ready", coached: false }).id, "retry: no instructions").toBe("none")
    expect(coach({ ...base, state: off, phase: "ready" }).id, "first run: before-beam tip").toBe("beforeBeam")

    // 5. Running Lens: panel shows the warning.
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    const st = main.state
    try {
      main.shield.sceneObject.getTransform().setLocalPosition(new vec3(260, 0, 120)) // well away
      st.phase = "beam"
      st.stepIndex = 2
      st.beamOn = true
      st.mode = "cine"
      st.tubeAngleDeg = -30
      st.beamElapsed = 0
      await placeUserAt(main, hx, hz)
      await nextFrame()
      await nextFrame()
      print(`[coach] live advice=${main.advice ? main.advice.id : "null"} title="${main.coachUI.titleText}"`)
      expect(main.advice !== null && main.advice.warn, "live warning").toBe(true)
      expect(main.coachUI.titleText).toBe("Direct scatter!")
    } finally {
      main.resetSession()
    }
  }
}
