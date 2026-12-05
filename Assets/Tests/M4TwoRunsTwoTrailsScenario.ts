/**
 * LEAF: m4_two_runs_two_trails — preview. Plays the whole case twice (first
 * try close to the table, retry standing back), pressing Retry in between.
 * Done when: two visible trails and the shown ratio matches dose().
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { CASE_STEPS } from "../Scripts/CaseState"
import { SAMPLE_DT, TrailSample } from "../Scripts/Debrief"
import { ISO_X, ISO_Z, dose } from "../Scripts/Dose"
import { pctText } from "../Scripts/DebriefUI"
import { UmbraMain } from "../Scripts/UmbraMain"
import { fmt, getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

async function playCase(main: UmbraMain, tag: string): Promise<void> {
  for (let i = 0; i < CASE_STEPS.length; i++) {
    const ok = await waitFor(() => main.state.pedalReady, 20000)
    expect(ok, `${tag}: pedal ready for step ${i}`).toBe(true)
    main.onPedal()
  }
  const done = await waitFor(() => main.debrief.visible, 25000)
  expect(done, `${tag}: debrief shows at case end`).toBe(true)
}

function recomputeTotal(main: UmbraMain, run: TrailSample[]): number {
  let t = 0
  for (const s of run) t += dose(s.x, s.z, { beamOn: s.beamOn, mode: s.mode, tubeAngleDeg: s.tubeAngleDeg, shields: main.state.shields }) * SAMPLE_DT
  return t
}

/** Mean + spread of the beam-on sample positions (the user should stand still). */
function where(run: TrailSample[]): { x: number; z: number; spread: number } {
  const on = run.filter((s) => s.beamOn)
  let x = 0, z = 0
  for (const s of on) { x += s.x; z += s.z }
  x /= Math.max(on.length, 1); z /= Math.max(on.length, 1)
  let spread = 0
  for (const s of on) spread = Math.max(spread, Math.sqrt((s.x - x) ** 2 + (s.z - z) ** 2))
  return { x, z, spread }
}

/** Stationary user: sum over steps of beamSeconds x dose(point, step). */
function analyticTotal(main: UmbraMain, x: number, z: number): number {
  let t = 0
  for (const s of CASE_STEPS) t += s.beamSeconds * dose(x, z, { beamOn: true, mode: s.mode, tubeAngleDeg: s.angleDeg, shields: main.state.shields })
  return t
}

@component
export class M4TwoRunsTwoTrailsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    main.startCase()
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    try {
      main.resetSession()
      await sleep(300)
      expect(main.trails.visibleCount, "no trails at start").toBe(0)

      const p1 = await placeUserAt(main, ISO_X, ISO_Z + 80)
      await playCase(main, "first try")
      expect(main.trails.visibleCount, "one trail after first try").toBe(1)
      expect(main.lastRatio === null, "no ratio on first try").toBe(true)
      print(`[m4] first try at (${fmt(p1.x, 1)}, ${fmt(p1.z, 1)}): ${main.debrief.lastVerdictText.replace(/\n/g, " ")} | dose ${main.debrief.lastStats[0].number}`)

      main.retry()
      await sleep(300)
      expect(main.debrief.visible, "Retry hides the debrief").toBe(false)
      expect(main.state.stepIndex, "Retry resets the case").toBe(0)
      expect(main.state.pedalReady, "pedal ready after Retry").toBe(true)

      const p2 = await placeUserAt(main, ISO_X, ISO_Z + 220)
      await playCase(main, "retry")

      const runs = main.recorder.runs
      expect(runs.length, "two recorded runs").toBe(2)
      expect(main.trails.visibleCount, "two visible trails").toBe(2)

      const t1 = recomputeTotal(main, runs[0])
      const t2 = recomputeTotal(main, runs[1])
      const shown = main.lastRatio!
      const w1 = where(runs[0])
      const w2 = where(runs[1])
      print(`[m4] placed p1=(${fmt(p1.x, 1)},${fmt(p1.z, 1)}) p2=(${fmt(p2.x, 1)},${fmt(p2.z, 1)}); sampled run1=(${fmt(w1.x, 1)},${fmt(w1.z, 1)}) spread ${fmt(w1.spread, 1)} run2=(${fmt(w2.x, 1)},${fmt(w2.z, 1)}) spread ${fmt(w2.spread, 1)}`)
      expect(w1.spread < 5 && w2.spread < 5, "user stood still during each run").toBe(true)
      const a1 = analyticTotal(main, w1.x, w1.z)
      const a2 = analyticTotal(main, w2.x, w2.z)
      print(`[m4] samples=${runs[0].length}/${runs[1].length} totals=${fmt(t1)}/${fmt(t2)} ratio shown=${fmt(shown, 4)} recomputed=${fmt(t2 / t1, 4)} analytic=${fmt(a2 / a1, 4)}`)
      print(`[m4] card: dose "${main.debrief.lastStats[0].number}" sub "${main.debrief.lastStats[0].sub}"`)
      expect(shown, "shown ratio = recomputed from dose()").toBeCloseTo(t2 / t1, 6)
      expect(Math.abs(shown / (a2 / a1) - 1) < 0.1, "ratio within 10% of the analytic dose() ratio").toBe(true)
      expect(shown < 1, "standing back beats the first try").toBe(true)
      // R2: the card shows each run as a share of standing at the bed; the retry's sub-line names the first try.
      const s1 = main.lastSummaries[0].share
      const s2 = main.lastSummaries[1].share
      expect(Math.abs(s2 / s1 / shown - 1) < 0.05, "share ratio ≈ dose ratio (same case, same reference)").toBe(true)
      expect(main.debrief.lastStats[0].number, "card: retry share").toBe(pctText(s2))
      expect(main.debrief.lastStats[0].sub, "card: first try share").toBe("first try: " + pctText(s1))
    } finally {
      rootT.setLocalPosition(origin)
      main.resetSession()
    }
  }
}
