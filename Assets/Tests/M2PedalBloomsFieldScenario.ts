/**
 * LEAF: m2_pedal_blooms_field — the doctor's pedal (R1: no nurse pedal; tests drive
 * onPedal with autoRun off): beam runs one step, ring shows dose > 0, then re-arms.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { findSceneObjectByName, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { CASE_STEPS } from "../Scripts/CaseState"
import { UmbraMain } from "../Scripts/UmbraMain"

@component
export class M2PedalBloomsFieldScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const rootObj = findSceneObjectByName("UmbraRoot")
    expect(rootObj, "UmbraRoot scene object").toBeTruthy()
    const main = rootObj.getComponent(UmbraMain.getTypeName()) as UmbraMain
    expect(main, "UmbraMain component on UmbraRoot").toBeTruthy()

    main.autoRun = false
    main.startCase() // past the intro card
    await sleep(200)

    // Before pinch
    print(`[m2] before: beamOn=${main.state.beamOn} isReady=${main.state.pedalReady} ringDose=${main.ring.currentDose}`)
    expect(main.state.beamOn, "beam off before pinch").toBe(false)
    expect(main.state.pedalReady, "pedal ready before pinch").toBe(true)

    const t0 = getTime()
    main.onPedal()
    await sleep(300)

    print(`[m2] after pinch: beamOn=${main.state.beamOn} isReady=${main.state.pedalReady} ringDose=${main.ring.currentDose.toFixed(4)}`)
    expect(main.state.beamOn, "beam on after pinch").toBe(true)
    expect(main.state.pedalReady, "pedal not ready while beam runs").toBe(false)
    expect(main.ring.currentDose, "ring dose while beam on").toBeGreaterThan(0)

    // Mid-beam: still on, ring still > 0
    await sleep(2500)
    print(`[m2] mid-beam t=${(getTime() - t0).toFixed(2)}s: beamOn=${main.state.beamOn} ringDose=${main.ring.currentDose.toFixed(4)}`)
    expect(main.state.beamOn, "beam still on mid-step").toBe(true)
    expect(main.ring.currentDose, "ring dose mid-beam").toBeGreaterThan(0)

    // Step 1 beam length + 0.5 s after the pinch
    const endAt = CASE_STEPS[0].beamSeconds + 0.5
    const remaining = endAt - (getTime() - t0)
    if (remaining > 0) await sleep(remaining * 1000)
    print(`[m2] after t=${(getTime() - t0).toFixed(2)}s: beamOn=${main.state.beamOn} isReady=${main.state.pedalReady} ringDose=${main.ring.currentDose}`)
    expect(main.state.beamOn, `beam off after ~${endAt} s`).toBe(false)
    expect(main.state.pedalReady, "pedal re-armed after beam").toBe(true)
  }
}
