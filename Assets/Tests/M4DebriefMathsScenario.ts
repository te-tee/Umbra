/**
 * LEAF: m4_debrief_maths — pure maths via Debrief.ts + Dose.ts. Synthetic
 * runs: totals, seconds in red, biggest single cost, apron line and the
 * retry ratio must all match a fresh recomputation from dose().
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { APRON_TRANSMISSION, RED_LEVEL, SAMPLE_DT, TrailRecorder, TrailSample, doseRatio, sampleAt, summarize } from "../Scripts/Debrief"
import { BeamMode, DoseState, ISO_X, ISO_Z, dose, doseLevel } from "../Scripts/Dose"
import { biggestText, ratioText } from "../Scripts/DebriefUI"

function block(n: number, x: number, z: number, beamOn: boolean, mode: BeamMode, angle: number): TrailSample[] {
  const s: DoseState = { beamOn, mode, tubeAngleDeg: angle }
  const out: TrailSample[] = []
  for (let i = 0; i < n; i++) out.push(sampleAt(x, z, s))
  return out
}

function recompute(run: TrailSample[]): { total: number; red: number } {
  let total = 0
  let red = 0
  for (const s of run) {
    const d = dose(s.x, s.z, { beamOn: s.beamOn, mode: s.mode, tubeAngleDeg: s.tubeAngleDeg })
    total += d * SAMPLE_DT
    if (doseLevel(d) >= RED_LEVEL) red++
  }
  return { total, red: red * SAMPLE_DT }
}

@component
export class M4DebriefMathsScenario extends Scenario {
  async run(): Promise<void> {
    // First try: 6 s fluoro near the table, 6 s cine at the table edge (tube side), idle walk.
    const first = [
      ...block(12, ISO_X, ISO_Z + 200, false, "fluoro", 15), // 3 s waiting, beam off
      ...block(24, ISO_X, ISO_Z + 140, true, "fluoro", 15),
      ...block(24, ISO_X, ISO_Z + 70, true, "cine", -30), // RAO -> nurse side hot
    ]
    // Retry: same timeline, stands back from the table.
    const retry = [
      ...block(12, ISO_X, ISO_Z + 200, false, "fluoro", 15),
      ...block(24, ISO_X, ISO_Z + 220, true, "fluoro", 15),
      ...block(24, ISO_X, ISO_Z + 220, true, "cine", -30),
    ]

    const a = summarize(first)
    const b = summarize(retry)
    const ra = recompute(first)
    const rb = recompute(retry)
    print(`[m4] first total=${a.total.toFixed(3)} (recomputed ${ra.total.toFixed(3)}) red=${a.redSeconds}s seconds=${a.seconds}`)
    print(`[m4] retry total=${b.total.toFixed(3)} (recomputed ${rb.total.toFixed(3)}) red=${b.redSeconds}s`)

    expect(a.total, "first total = sum dose x dt").toBeCloseTo(ra.total, 9)
    expect(b.total, "retry total = sum dose x dt").toBeCloseTo(rb.total, 9)
    expect(a.redSeconds, "first red seconds").toBeCloseTo(ra.red, 9)
    expect(b.redSeconds, "retry red seconds").toBeCloseTo(rb.red, 9)
    expect(a.seconds, "first run length").toBeCloseTo(60 * SAMPLE_DT, 9)

    // Beam-off samples add nothing.
    const offOnly = summarize(block(40, ISO_X, ISO_Z + 60, false, "cine", -30))
    expect(offOnly.total, "beam off -> 0").toBe(0)
    expect(offOnly.biggest === null, "beam off -> no biggest cost").toBe(true)

    // Biggest single cost: 6 s at the table edge during cine.
    const big = a.biggest!
    print(`[m4] biggest: ${biggestText(big)} | groups=${a.groups.length}`)
    expect(big.zone, "biggest zone").toBe("at the table edge")
    expect(big.mode, "biggest mode").toBe("cine")
    expect(big.seconds, "biggest seconds").toBeCloseTo(6, 9)
    const edge = dose(ISO_X, ISO_Z + 70, { beamOn: true, mode: "cine", tubeAngleDeg: -30 }) * 24 * SAMPLE_DT
    expect(big.share, "biggest share = its dose / total").toBeCloseTo(edge / ra.total, 9)
    let sum = 0
    for (const g of a.groups) sum += g.share
    expect(sum, "shares sum to 1").toBeCloseTo(1, 9)

    // Apron vs eyes.
    expect(a.body, "body under apron").toBeCloseTo(a.total * APRON_TRANSMISSION, 9)
    expect(1 - APRON_TRANSMISSION >= 0.9, "apron cuts ~95%").toBe(true)

    // Ratio = retry / first, recomputed from dose().
    const ratio = doseRatio(a, b)
    print(`[m4] ratio=${ratio.toFixed(4)} expected=${(rb.total / ra.total).toFixed(4)} -> "${ratioText(ratio)}"`)
    expect(ratio, "ratio matches dose()").toBeCloseTo(rb.total / ra.total, 9)
    expect(ratio < 1, "standing back lowers the dose").toBe(true)
    expect(doseRatio(offOnly, a), "first run with no dose -> 1").toBe(1)

    // Recorder: fixed 0.25 s clock regardless of frame dt.
    const rec = new TrailRecorder()
    const st: DoseState = { beamOn: true, mode: "fluoro", tubeAngleDeg: 15 }
    rec.start()
    for (let i = 0; i < 300; i++) rec.tick(1 / 60, ISO_X, ISO_Z + 150, st) // 5 s
    rec.stop()
    rec.tick(1, ISO_X, ISO_Z + 150, st) // ignored after stop
    print(`[m4] recorder samples over 5 s = ${rec.current!.length}`)
    expect(rec.current!.length, "~20 samples in 5 s").toBeWithinRange(19, 20)
  }
}
