/**
 * Debrief.ts — pure trail + debrief maths (no scene access). Every number on
 * the debrief card comes from here, and every dose here comes from dose().
 *
 *  - TrailRecorder: samples the user's floor position every SAMPLE_DT seconds.
 *  - summarize(): relative total, seconds in red, biggest single cost, apron vs eyes.
 *  - doseRatio(): retry total / first-try total (lower is better).
 * Relative units only; the card never shows the total itself, only ratios/shares.
 */
import { BeamMode, DoseState, ISO_X, ISO_Z, dose, doseLevel, inShadow } from "./Dose"

export const SAMPLE_DT = 0.25
/** doseLevel at or above this counts as "in the red". */
export const RED_LEVEL = 0.66
/** Lead apron passes ~5% of scatter to the body (cuts ~95%); the eyes get 100%. */
export const APRON_TRANSMISSION = 0.05
export const MAX_SAMPLES = 2000

export interface TrailSample {
  x: number
  z: number
  /** Relative dose rate at this point, straight from dose(). */
  dose: number
  beamOn: boolean
  mode: BeamMode
  tubeAngleDeg: number
  /** The nurse was holding the patient's hand. */
  holding: boolean
  /** The nurse stood in a shield's shadow. */
  shadowed: boolean
}

export type Zone = "at the table edge" | "near the table" | "back from the table"

export function zoneOf(x: number, z: number): Zone {
  const r = Math.sqrt((x - ISO_X) * (x - ISO_X) + (z - ISO_Z) * (z - ISO_Z))
  if (r < 100) return "at the table edge"
  if (r < 180) return "near the table"
  return "back from the table"
}

export function sampleAt(x: number, z: number, state: DoseState, holding: boolean = false): TrailSample {
  const shadowed = inShadow(x, z, state.shields)
  return { x, z, dose: dose(x, z, state), beamOn: state.beamOn, mode: state.mode, tubeAngleDeg: state.tubeAngleDeg, holding, shadowed }
}

export interface CostGroup {
  zone: Zone
  mode: BeamMode
  seconds: number
  /** Share of the run's total dose, 0..1. */
  share: number
}

export interface RunSummary {
  /** Relative dose (sum of dose x SAMPLE_DT). Eyes get all of it. */
  total: number
  /** Body dose under the apron (total x APRON_TRANSMISSION). */
  body: number
  seconds: number
  redSeconds: number
  /** Beam-on seconds spent holding the patient's hand. */
  handSeconds: number
  /** The part of handSeconds spent in a shield's shadow. */
  handShadowSeconds: number
  /** Largest share by (zone, beam mode); null when the run had no dose. */
  biggest: CostGroup | null
  groups: CostGroup[]
}

export function summarize(samples: TrailSample[]): RunSummary {
  let total = 0
  let red = 0
  let held = 0
  let heldShadowed = 0
  const map: { [k: string]: { zone: Zone; mode: BeamMode; n: number; dose: number } } = {}
  for (const s of samples) {
    total += s.dose * SAMPLE_DT
    if (doseLevel(s.dose) >= RED_LEVEL) red++
    if (s.beamOn && s.holding) {
      held++
      if (s.shadowed) heldShadowed++
    }
    if (!s.beamOn || s.dose <= 0) continue
    const zone = zoneOf(s.x, s.z)
    const key = zone + "|" + s.mode
    if (!map[key]) map[key] = { zone, mode: s.mode, n: 0, dose: 0 }
    map[key].n++
    map[key].dose += s.dose * SAMPLE_DT
  }
  const groups: CostGroup[] = []
  for (const k in map) {
    const g = map[k]
    groups.push({ zone: g.zone, mode: g.mode, seconds: g.n * SAMPLE_DT, share: total > 0 ? g.dose / total : 0 })
  }
  groups.sort((a, b) => b.share - a.share)
  return {
    total,
    body: total * APRON_TRANSMISSION,
    seconds: samples.length * SAMPLE_DT,
    redSeconds: red * SAMPLE_DT,
    handSeconds: held * SAMPLE_DT,
    handShadowSeconds: heldShadowed * SAMPLE_DT,
    biggest: groups.length > 0 ? groups[0] : null,
    groups,
  }
}

/** retry / first (lower = better). 1 when the first run had no dose. */
export function doseRatio(first: RunSummary, retry: RunSummary): number {
  if (first.total <= 0) return 1
  return retry.total / first.total
}

/** Samples runs on a fixed clock. Run 0 = first try, the last = latest retry. */
export class TrailRecorder {
  readonly runs: TrailSample[][] = []
  private acc: number = 0
  private recording: boolean = false

  get isRecording(): boolean {
    return this.recording
  }

  get current(): TrailSample[] | null {
    return this.runs.length > 0 ? this.runs[this.runs.length - 1] : null
  }

  start(): void {
    this.runs.push([])
    this.acc = 0
    this.recording = true
  }

  stop(): void {
    this.recording = false
  }

  clear(): void {
    this.runs.length = 0
    this.recording = false
    this.acc = 0
  }

  /** Call every frame with the user's floor position (world-root frame). */
  tick(dt: number, x: number, z: number, state: DoseState, holding: boolean = false): void {
    if (!this.recording) return
    const run = this.current
    if (!run) return
    this.acc += dt
    while (this.acc >= SAMPLE_DT) {
      this.acc -= SAMPLE_DT
      if (run.length < MAX_SAMPLES) run.push(sampleAt(x, z, state, holding))
    }
  }
}
