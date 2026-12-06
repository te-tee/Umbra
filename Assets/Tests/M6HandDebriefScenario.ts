/**
 * LEAF: m6_hand_debrief — N3: comfort seconds (hand held, beam off) and hand-during-beam
 * seconds match a recompute from the samples, and the live debrief ring tells them.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { COMFORT_MIN_S, SAMPLE_DT, TrailSample, sampleAt, summarize } from "../Scripts/Debrief"
import { comfortNumber, handBeamSub, verdictText } from "../Scripts/DebriefUI"
import { DoseState, ISO_X, ISO_Z } from "../Scripts/Dose"
import { DWELL_S } from "../Scripts/PatientHand"
import { getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

function recompute(run: TrailSample[]): { comfort: number; beam: number } {
  let comfort = 0
  let beam = 0
  for (const s of run) {
    if (!s.holding) continue
    if (s.beamOn) beam += SAMPLE_DT
    else comfort += SAMPLE_DT
  }
  return { comfort, beam }
}

@component
export class M6HandDebriefScenario extends Scenario {
  async run(): Promise<void> {
    // Pure: 4 s held with the beam off, 2 s held with it on, 3 s on without the hand.
    const on: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: 30, shields: [] }
    const off: DoseState = { beamOn: false, mode: "cine", tubeAngleDeg: 30, shields: [] }
    const run: TrailSample[] = []
    const add = (n: number, state: DoseState, holding: boolean) => {
      for (let i = 0; i < n; i++) run.push(sampleAt(ISO_X, ISO_Z + 100, state, holding))
    }
    add(16, off, true)
    add(8, on, true)
    add(12, on, false)
    const sum = summarize(run)
    print(`[m6] comfort=${sum.comfortSeconds}s handBeam=${sum.handBeamSeconds}s | ${comfortNumber(sum.comfortSeconds, COMFORT_MIN_S)} / ${handBeamSub(sum.handBeamSeconds)}`)
    expect(sum.comfortSeconds, "comfort = held with the beam off").toBeCloseTo(4, 9)
    expect(sum.handBeamSeconds, "hand during beam").toBeCloseTo(2, 9)
    expect(sum.comfortSeconds, "matches recompute").toBeCloseTo(recompute(run).comfort, 9)
    expect(sum.handBeamSeconds, "matches recompute").toBeCloseTo(recompute(run).beam, 9)
    expect(handBeamSub(0), "the goal reads 0 s ✓").toBe("Hand during beam: 0 s ✓")
    expect(handBeamSub(0.25), "any beam hold shows").toBe("Hand during beam: 1 s ✗")
    expect(comfortNumber(4, COMFORT_MIN_S), "enough comfort gets a tick").toBe("4 s ✓")
    expect(comfortNumber(1, COMFORT_MIN_S), "too short: no tick").toBe("1 s")
    expect(verdictText("aloneLow").indexOf("alone") >= 0, "the verdict names the lonely patient").toBe(true)

    // Live: take the hand with the beam off, keep holding as the beam fires (auto-release), read the card.
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    try {
      main.startCase()
      main.hand.activate()
      await placeUserAt(main, main.hand.spotX, main.hand.spotZ)
      main.onPedal() // recording starts with the first pedal; Fluoro fires at once...
      await waitFor(() => !main.state.beamOn, 15000) // ...let it end, then comfort between runs
      expect(await waitFor(() => main.holdingHand, (DWELL_S + 2) * 1000), "hand taken by staying").toBe(true)
      await sleep(2500)
      main.onPedal() // LAO: 3 s countdown, then the beam fires while still holding
      await waitFor(() => main.state.beamOn, 5000)
      expect(await waitFor(() => !main.holdingHand, 3000), "hand let go after the warning").toBe(true)
      await sleep(500)
      main.showDebrief()
      const live = main.recorder.runs[0]
      const shown = main.lastSummaries[0]
      const again = recompute(live)
      print(`[m6] live comfort=${shown.comfortSeconds}s handBeam=${shown.handBeamSeconds}s samples=${live.length}`)
      const ring = main.debrief.lastStats[1]
      print(`[m6] comfort ring: ${ring.number} / ${ring.sub}`)
      expect(shown.comfortSeconds, "comforted ~2.5 s + the 3 s countdown").toBeWithinRange(4, 7.5)
      expect(shown.handBeamSeconds, "held into the beam until the warning ended").toBeWithinRange(1, 2.5)
      expect(shown.comfortSeconds, "live matches recompute").toBeCloseTo(again.comfort, 9)
      expect(shown.handBeamSeconds, "live matches recompute").toBeCloseTo(again.beam, 9)
      expect(ring.number, "ring shows the comfort seconds").toBe(comfortNumber(shown.comfortSeconds, COMFORT_MIN_S))
      expect(ring.sub, "ring tells the hand during beam").toBe(handBeamSub(shown.handBeamSeconds))
    } finally {
      rootT.setLocalPosition(origin)
      main.resetSession()
      main.autoRun = true
    }
  }
}
