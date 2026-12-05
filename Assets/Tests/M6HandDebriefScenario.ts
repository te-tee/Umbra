/**
 * LEAF: m6_hand_debrief — hand-held and in-shadow seconds match a recompute
 * from the samples (beam-on only), and the live debrief card tells them.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { SAMPLE_DT, TrailSample, sampleAt, summarize } from "../Scripts/Debrief"
import { handSub, verdictText } from "../Scripts/DebriefUI"
import { DoseState, ISO_X, ISO_Z, inShadow } from "../Scripts/Dose"
import { DWELL_S } from "../Scripts/PatientHand"
import { getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

function recompute(run: TrailSample[], state: DoseState): { held: number; shadow: number } {
  let held = 0
  let shadow = 0
  for (const s of run) {
    if (!s.beamOn || !s.holding) continue
    held += SAMPLE_DT
    if (inShadow(s.x, s.z, state.shields)) shadow += SAMPLE_DT
  }
  return { held, shadow }
}

@component
export class M6HandDebriefScenario extends Scenario {
  async run(): Promise<void> {
    // Pure: 2 s held unshielded, 3 s held shielded, 1 s held with the beam off, 4 s shielded without the hand.
    const shields = [{ ax: ISO_X - 60, az: ISO_Z + 70, bx: ISO_X + 60, bz: ISO_Z + 70 }]
    const on: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30, shields }
    const off: DoseState = { beamOn: false, mode: "cine", tubeAngleDeg: -30, shields }
    const run: TrailSample[] = []
    const add = (n: number, z: number, state: DoseState, holding: boolean) => {
      for (let i = 0; i < n; i++) run.push(sampleAt(ISO_X, z, state, holding))
    }
    add(8, ISO_Z + 50, on, true)
    add(12, ISO_Z + 110, on, true)
    add(4, ISO_Z + 110, off, true)
    add(16, ISO_Z + 110, on, false)
    const sum = summarize(run)
    print(`[m6] hand=${sum.handSeconds}s shadow=${sum.handShadowSeconds}s | ${handSub(sum.handSeconds, sum.handShadowSeconds)}`)
    expect(sum.handSeconds, "held beam-on seconds").toBeCloseTo(5, 9)
    expect(sum.handShadowSeconds, "held seconds in the shadow").toBeCloseTo(3, 9)
    expect(sum.handSeconds, "matches recompute").toBeCloseTo(recompute(run, on).held, 9)
    expect(sum.handShadowSeconds, "shadow matches recompute").toBeCloseTo(recompute(run, on).shadow, 9)
    expect(handSub(0, 0), "never held is said plainly").toBe("not held")
    expect(verdictText("aloneLow").indexOf("alone") >= 0, "the verdict names the lonely patient").toBe(true)

    // Live: hold the hand during a beam, then read the card.
    await sleep(1500)
    const main = getMain()
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    try {
      main.startCase()
      main.hand.activate()
      await placeUserAt(main, main.hand.spotX, main.hand.spotZ)
      expect(await waitFor(() => main.holdingHand, (DWELL_S + 2) * 1000), "hand taken by staying").toBe(true)
      main.onPedal()
      await sleep(3000)
      main.showDebrief()
      const live = main.recorder.runs[0]
      const shown = main.lastSummaries[0]
      const again = recompute(live, main.state)
      print(`[m6] live hand=${shown.handSeconds}s shadow=${shown.handShadowSeconds}s samples=${live.length}`)
      const ring = main.debrief.lastStats[1]
      print(`[m6] hand ring: ${ring.number} / ${ring.sub}`)
      expect(shown.handSeconds, "held about 3 s").toBeWithinRange(2, 4)
      expect(shown.handSeconds, "live matches recompute").toBeCloseTo(again.held, 9)
      expect(shown.handShadowSeconds, "live shadow matches recompute").toBeCloseTo(again.shadow, 9)
      // R2: the hand-in-shadow moment is the "Hand held" ring stat.
      expect(ring.number, "ring shows the hand seconds").toBe(Math.round(shown.handSeconds) + " s")
      expect(ring.sub, "ring tells the shielded part").toBe(handSub(shown.handSeconds, shown.handShadowSeconds))
    } finally {
      rootT.setLocalPosition(origin)
      main.resetSession()
    }
  }
}
