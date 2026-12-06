/**
 * LEAF: n3_comfort_between_runs — N3 done criterion, live.
 *  - Red edge warning only at the patient: unshielded at the hand spot / table edge or
 *    holding -> yes; behind the shield or well back -> no.
 *  - Fluoro fires with you at the bed: edge warning + coach "Beam on: let go".
 *  - Care pause: the patient asks as Fluoro ends; the hand is takeable (beam off);
 *    holding it counts comfort; the doctor cues LAO once comfort >= COMFORT_MIN_S
 *    (well before CARE_MAX_S); coach "goodComfort", then "letGoCountdown".
 *  - Still holding when LAO fires: edge warning, then the hand lets go.
 *  - Debrief: comfort >= COMFORT_MIN_S, hand during beam > 0 -> verdict handInBeam,
 *    ring sub "Hand during beam: N s ✗".
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { CASE_STEPS } from "../Scripts/CaseState"
import { COMFORT_MIN_S, verdict } from "../Scripts/Debrief"
import { handBeamSub } from "../Scripts/DebriefUI"
import { ISO_X, ISO_Z } from "../Scripts/Dose"
import { EDGE_WARN_S } from "../Scripts/EdgeWarning"
import { DWELL_S } from "../Scripts/PatientHand"
import { CARE_MAX_S } from "../Scripts/UmbraMain"
import { fmt, getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

@component
export class N3ComfortScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const hand = main.hand
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    try {
      // 1. Who gets the edge warning (no beam needed: the check reads position + hand).
      await placeUserAt(main, hand.spotX, hand.spotZ)
      expect(main.atPatientWhenBeamFires(), "unshielded in the hand spot -> warn").toBe(true)
      await placeUserAt(main, ISO_X, ISO_Z + 70)
      expect(main.atPatientWhenBeamFires(), "unshielded at the table edge -> warn").toBe(true)
      await placeUserAt(main, hand.spotX, hand.spotZ + 250)
      expect(main.atPatientWhenBeamFires(), "well back -> no warn").toBe(false)
      const seg = main.shield.segment
      const sx = (seg.ax + seg.bx) / 2, sz = (seg.az + seg.bz) / 2
      // Directly behind the shield's midpoint, seen from the source.
      const len = Math.sqrt((sx - ISO_X) ** 2 + (sz - ISO_Z) ** 2)
      await placeUserAt(main, sx + ((sx - ISO_X) / len) * 30, sz + ((sz - ISO_Z) / len) * 30)
      print(`[n3] behind shield: shadowed=${main.you.state} warn=${main.atPatientWhenBeamFires()}`)
      expect(main.atPatientWhenBeamFires(), "behind the shield -> no warn").toBe(false)

      // 2. Fluoro fires with you at the bed: edge warning + coach.
      await placeUserAt(main, hand.spotX, hand.spotZ)
      const fired0 = main.edgeWarn.fired
      main.onPedal()
      await sleep(300)
      expect(main.state.beamOn, "Fluoro on").toBe(true)
      expect(main.edgeWarn.fired, "edge warning fired").toBe(fired0 + 1)
      expect(main.edgeWarn.visible, "edge warning showing").toBe(true)
      expect(main.advice ? main.advice.id : "", "coach: let go, shield").toBe("beamLetGo")
      await sleep(EDGE_WARN_S * 1000 + 300)
      expect(main.edgeWarn.visible, "edge warning ends").toBe(false)

      // 3. Care pause: the doctor (autoRun) waits for comfort.
      expect(await waitFor(() => !main.state.beamOn, (CASE_STEPS[0].beamSeconds + 2) * 1000), "Fluoro ends").toBe(true)
      expect(hand.active, "patient asked").toBe(true)
      expect(main.carePause, "care pause on").toBe(true)
      expect(hand.takeable, "takeable with the beam off").toBe(true)
      main.autoRun = true
      const t0 = getTime()
      expect(await waitFor(() => main.holdingHand, (DWELL_S + 2) * 1000), "hand taken in the pause").toBe(true)
      await sleep(300)
      expect(main.advice ? main.advice.id : "", "coach: good, comfort now").toBe("goodComfort")
      expect(await waitFor(() => main.state.phase === "countdown", CARE_MAX_S * 1000), "LAO countdown").toBe(true)
      const waited = getTime() - t0
      print(`[n3] doctor cued after ${fmt(waited, 2)} s, comfort in pause=${fmt(main.careComfort, 2)} s`)
      expect(main.careComfort, "cued after enough comfort").toBeGreaterThan(COMFORT_MIN_S - 0.05)
      expect(waited, "well before the max wait").toBeLessThan(CARE_MAX_S - 2)
      expect(hand.takeable, "not takeable on the countdown").toBe(false)
      await sleep(300)
      expect(main.advice ? main.advice.id : "", "coach: let go, step behind the shield").toBe("letGoCountdown")

      // 4. Still holding as LAO fires: edge warning, then auto-release.
      const fired1 = main.edgeWarn.fired
      expect(await waitFor(() => main.state.beamOn, 5000), "LAO fires").toBe(true)
      expect(main.edgeWarn.fired, "edge warning on LAO").toBe(fired1 + 1)
      expect(main.holdingHand, "still holding during the warning").toBe(true)
      expect(await waitFor(() => !main.holdingHand, (EDGE_WARN_S + 1) * 1000), "hand lets go after the warning").toBe(true)
      main.autoRun = false

      // 5. Debrief.
      main.showDebrief()
      await sleep(400)
      const sum = main.lastSummaries[0]
      print(`[n3] debrief: comfort=${sum.comfortSeconds}s handBeam=${sum.handBeamSeconds}s verdict=${verdict(sum)} ring=${JSON.stringify(main.debrief.lastStats[1])}`)
      expect(sum.comfortSeconds, "comfort counted in the pause").toBeGreaterThan(COMFORT_MIN_S)
      expect(sum.handBeamSeconds, "hand during beam = the warning").toBeWithinRange(1, EDGE_WARN_S + 0.75)
      expect(verdict(sum), "held into the beam").toBe("handInBeam")
      expect(main.debrief.lastStats[1].sub, "ring tells it").toBe(handBeamSub(sum.handBeamSeconds))
    } finally {
      rootT.setLocalPosition(origin)
      main.autoRun = false
      main.resetSession()
    }
  }
}
