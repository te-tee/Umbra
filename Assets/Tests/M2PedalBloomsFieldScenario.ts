/**
 * LEAF: m2_pedal_blooms_field — interaction in preview: pinch the pedal, beam runs
 * ~6 s, ring shows dose > 0, then the pedal re-arms.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { findSceneObjectByName, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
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

    main.startCase() // past the intro card
    await sleep(200)

    // Before pinch
    print(`[m2] before: beamOn=${main.state.beamOn} isReady=${main.pedal.isReady} ringDose=${main.ring.currentDose}`)
    expect(main.state.beamOn, "beam off before pinch").toBe(false)
    expect(main.pedal.isReady, "pedal ready before pinch").toBe(true)

    const pedal = findInteractableByName("PedalButton", undefined, true)
    expect(pedal, "PedalButton interactable").toBeTruthy()
    const interactor = new DefaultLeafInteractor()
    const t0 = getTime()
    await interactor.trigger(pedal)
    await sleep(300)

    print(`[m2] after pinch: beamOn=${main.state.beamOn} isReady=${main.pedal.isReady} ringDose=${main.ring.currentDose.toFixed(4)}`)
    expect(main.state.beamOn, "beam on after pinch").toBe(true)
    expect(main.pedal.isReady, "pedal not ready while beam runs").toBe(false)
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
    print(`[m2] after t=${(getTime() - t0).toFixed(2)}s: beamOn=${main.state.beamOn} isReady=${main.pedal.isReady} ringDose=${main.ring.currentDose}`)
    expect(main.state.beamOn, `beam off after ~${endAt} s`).toBe(false)
    expect(main.pedal.isReady, "pedal re-armed after beam").toBe(true)
  }
}
