/**
 * LEAF: hand_take_release — preview interaction. Pinching the patient's hand
 * does nothing before the patient asks; once Fluoro ends (beam off, N3 care pause)
 * the hand can be taken from inside the spot (pinch, or stay DWELL_S) and is
 * released on leaving it. N3: from the LAO countdown on it is not takeable and
 * does not glow (pinch and staying do nothing).
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { DWELL_S, SPOT_RADIUS_CM } from "../Scripts/PatientHand"
import { fmt, getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

@component
export class HandTakeReleaseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    main.startCase()
    const hand = main.hand
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    const interactor = new DefaultLeafInteractor()
    try {
      const handI = findInteractableByName("PatientHand", undefined, true)
      expect(handI, "PatientHand interactable").toBeTruthy()

      // In the spot, before the patient asks: pinch does nothing.
      let u = await placeUserAt(main, hand.spotX, hand.spotZ)
      print(`[hand] user local=(${fmt(u.x, 1)},${fmt(u.z, 1)}) spot=(${hand.spotX},${hand.spotZ}) inSpot=${hand.inSpot} active=${hand.active}`)
      expect(hand.inSpot, "user in spot").toBe(true)
      expect(hand.active, "hand inactive at start").toBe(false)
      await interactor.trigger(handI)
      await sleep(200)
      print(`[hand] pinch before activation: holding=${main.holdingHand}`)
      expect(main.holdingHand, "pinch before activation does nothing").toBe(false)

      // Step 1 (Fluoro) via the doctor's pedal: hand still inactive.
      main.onPedal()
      await sleep(200)
      expect(main.state.stepIndex).toBe(0)
      expect(main.state.beamOn, "Fluoro beam on").toBe(true)
      expect(hand.active, "hand inactive during Fluoro").toBe(false)
      await interactor.trigger(handI)
      await sleep(200)
      expect(main.holdingHand, "pinch during Fluoro does nothing").toBe(false)
      const rearmed = await waitFor(() => main.state.pedalReady, 20000)
      expect(rearmed, "pedal re-armed after Fluoro").toBe(true)
      // Patient asks the moment Fluoro ends, before the LAO pedal.
      expect(main.state.beamOn, "beam off between Fluoro and LAO").toBe(false)
      expect(hand.active, "patient asks as soon as Fluoro ends").toBe(true)

      expect(hand.takeable, "N3: takeable in the care pause").toBe(true)

      // Pinch from inside the spot -> holding.
      u = await placeUserAt(main, hand.spotX + 10, hand.spotZ - 10)
      expect(hand.inSpot, "user still in spot").toBe(true)
      await interactor.trigger(handI)
      await sleep(200)
      print(`[hand] pinch in spot: holding=${main.holdingHand}`)
      expect(main.holdingHand, "hand taken").toBe(true)

      // Step out of the spot -> released.
      u = await placeUserAt(main, hand.spotX + SPOT_RADIUS_CM + 40, hand.spotZ + 30)
      await sleep(100)
      const dist = Math.sqrt((u.x - hand.spotX) ** 2 + (u.z - hand.spotZ) ** 2)
      print(`[hand] stepped out: dist=${fmt(dist, 1)} cm inSpot=${hand.inSpot} holding=${main.holdingHand}`)
      expect(hand.inSpot).toBe(false)
      expect(main.holdingHand, "released on leaving spot").toBe(false)

      // Pinching from outside the spot does nothing.
      await interactor.trigger(handI)
      await sleep(200)
      print(`[hand] pinch outside spot: holding=${main.holdingHand}`)
      expect(main.holdingHand, "pinch outside spot does nothing").toBe(false)
      expect(hand.progress, "no count outside the spot").toBe(0)

      // Staying in the spot takes the hand without a pinch; a short pass does not.
      await placeUserAt(main, hand.spotX, hand.spotZ)
      await sleep(500)
      expect(main.holdingHand, "not taken by passing through").toBe(false)
      expect(hand.progress, "ring is filling").toBeGreaterThan(0)
      await placeUserAt(main, hand.spotX + SPOT_RADIUS_CM + 40, hand.spotZ + 30)
      await sleep(200)
      expect(hand.progress, "count resets on leaving").toBe(0)
      await placeUserAt(main, hand.spotX, hand.spotZ)
      const dwelled = await waitFor(() => main.holdingHand, (DWELL_S + 2) * 1000)
      print(`[hand] stayed in spot: holding=${main.holdingHand}`)
      expect(dwelled, "hand taken by staying").toBe(true)
      await placeUserAt(main, hand.spotX + SPOT_RADIUS_CM + 40, hand.spotZ + 30)
      await sleep(100)
      expect(main.holdingHand, "released after staying").toBe(false)

      // N3: LAO pedal -> countdown, then beam: not takeable, no glow, pinch and staying do nothing.
      main.onPedal()
      await sleep(300)
      print(`[hand] after LAO pedal: stepIndex=${main.state.stepIndex} phase=${main.state.phase} takeable=${hand.takeable}`)
      expect(main.state.stepIndex).toBe(1)
      expect(main.state.phase, "LAO counts down").toBe("countdown")
      expect(hand.active, "hand still active").toBe(true)
      expect(hand.takeable, "not takeable on the countdown").toBe(false)
      await placeUserAt(main, hand.spotX, hand.spotZ)
      await interactor.trigger(handI)
      await sleep(200)
      expect(main.holdingHand, "pinch on the countdown does nothing").toBe(false)
      expect(await waitFor(() => main.state.beamOn, 5000), "LAO beam fires").toBe(true)
      await sleep((DWELL_S + 0.5) * 1000)
      expect(main.holdingHand, "staying in the spot during the beam does not take it").toBe(false)
      expect(hand.progress, "no count during the beam").toBe(0)
      expect(hand.spotObject.enabled, "spot hidden during the beam").toBe(false)
    } finally {
      rootT.setLocalPosition(origin)
    }
  }
}
