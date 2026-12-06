/**
 * Debrief.ts — pure trail + debrief maths (no scene access). Every number on
 * the debrief card comes from here, and every dose here comes from dose().
 *
 *  - TrailRecorder: samples the user's floor position every SAMPLE_DT seconds.
 *  - summarize(): relative total, seconds in red, biggest single cost, apron vs eyes.
 *  - doseRatio(): retry total / first-try total (lower is better).
 *  - R2: refTotal = what you'd get standing unshielded at the bed (the hand spot)
 *    through the same case; share = total / refTotal is the debrief's one dose
 *    number. verdict() turns a run into one of four lessons.
 * Relative units only; the card never shows the total itself, only ratios/shares.
 */
import { BeamMode, DoseState, FloorPoint, ISO_X, ISO_Z, dose, doseLevel, inShadow } from "./Dose"

/** Where the nurse stands to hold the hand (PatientHand: HAND_X, ISO_Z + HAND_DZ + SPOT_OUT_CM). Reference for share. */
export const BEDSIDE_REF: FloorPoint = { x: -20, z: ISO_Z + 26 + 75 }
/** share at or below this = "low dose" (vs the hand circle: standing 2.5 m back ~17%, the start spot ~45%). */
export const LOW_SHARE = 0.25
/** Holding the hand counts from this many beam seconds, and "from the shadow" from this shielded fraction. */
export const HELD_MIN_S = 3
export const SHIELDED_FRACTION = 0.7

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
  /** Beam-on seconds with the tube on the nurse's side (RAO), and the part of them holding the hand. */
  hotBeamSeconds: number
  hotHandSeconds: number
  /** Beam-on seconds, and the part of them you stood in a shield's shadow (R2 ring stat). */
  beamSeconds: number
  shadowSeconds: number
  /** Same case, standing unshielded at BEDSIDE_REF; and total / refTotal (0 when no beam). */
  refTotal: number
  share: number
  /** Largest share by (zone, beam mode); null when the run had no dose. */
  biggest: CostGroup | null
  groups: CostGroup[]
}

export function summarize(samples: TrailSample[], ref: FloorPoint = BEDSIDE_REF): RunSummary {
  let total = 0
  let refTotal = 0
  let red = 0
  let held = 0
  let heldShadowed = 0
  let beam = 0
  let shadowed = 0
  let hotBeam = 0
  let hotHeld = 0
  const map: { [k: string]: { zone: Zone; mode: BeamMode; n: number; dose: number } } = {}
  for (const s of samples) {
    total += s.dose * SAMPLE_DT
    refTotal += dose(ref.x, ref.z, { beamOn: s.beamOn, mode: s.mode, tubeAngleDeg: s.tubeAngleDeg }) * SAMPLE_DT
    if (doseLevel(s.dose) >= RED_LEVEL) red++
    if (s.beamOn) {
      beam++
      if (s.shadowed) shadowed++
    }
    if (s.beamOn && s.holding) {
      held++
      if (s.shadowed) heldShadowed++
    }
    if (s.beamOn && s.tubeAngleDeg < 0) {
      hotBeam++
      if (s.holding) hotHeld++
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
    hotBeamSeconds: hotBeam * SAMPLE_DT,
    hotHandSeconds: hotHeld * SAMPLE_DT,
    beamSeconds: beam * SAMPLE_DT,
    shadowSeconds: shadowed * SAMPLE_DT,
    refTotal,
    share: refTotal > 0 ? total / refTotal : 0,
    biggest: groups.length > 0 ? groups[0] : null,
    groups,
  }
}

/** The run's lesson: did you hold the hand, and was it from the shadow / at low dose? */
export type Verdict = "handShadow" | "handExposed" | "aloneLow" | "aloneHigh"

export function verdict(r: RunSummary): Verdict {
  if (r.handSeconds >= HELD_MIN_S) {
    return r.handShadowSeconds / r.handSeconds >= SHIELDED_FRACTION ? "handShadow" : "handExposed"
  }
  return r.share <= LOW_SHARE ? "aloneLow" : "aloneHigh"
}

/**
 * R3b Assess target: hold the hand at least this many beam seconds, SHIELDED_FRACTION of it in the shadow.
 * 6 s (was 10 s, Phyo play-test): 10 s equals the LAO beam, so it silently required holding through RAO cine.
 * 6 s = more than half of LAO: you answered the patient. Letting go for RAO is allowed (a tip says why you could stay).
 */
export const ASSESS_HOLD_S = 6

export type AssessResult = "pass" | "short" | "exposed"

/** short = not held long enough; exposed = held, but mostly in the scatter. */
export function assessResult(r: RunSummary): AssessResult {
  if (r.handSeconds < ASSESS_HOLD_S) return "short"
  return r.handShadowSeconds / r.handSeconds >= SHIELDED_FRACTION ? "pass" : "exposed"
}

export function assessPass(r: RunSummary): boolean {
  return assessResult(r) === "pass"
}

/** You held the hand, but not during the RAO beam (the tube on your side): behind the shield you could have stayed. */
export function letGoForRao(r: RunSummary): boolean {
  return r.handSeconds >= HELD_MIN_S && r.hotBeamSeconds > 0 && r.hotHandSeconds < SAMPLE_DT
}

/** Finish card: the whole session at a glance. */
export interface SessionSummary {
  runs: number
  learnRuns: number
  assessRuns: number
  /** Lowest share of the bedside dose over all runs; null with no runs. */
  bestShare: number | null
  /** null = no Assess run yet. */
  assessPassed: boolean | null
  /** The run with the most hand time in the shadow (ties: longer hold): its hand seconds and shielded seconds. */
  bestHandSeconds: number
  bestHandShadowSeconds: number
}

export function sessionSummary(runs: RunSummary[], modes: ("learn" | "assess")[]): SessionSummary {
  let bestShare: number | null = null
  let assessPassed: boolean | null = null
  let best: RunSummary | null = null
  runs.forEach((r, i) => {
    if (r.refTotal > 0 && (bestShare === null || r.share < bestShare)) bestShare = r.share
    if (modes[i] === "assess") assessPassed = assessPassed === true || assessPass(r)
    // Most shielded hand time; ties (e.g. none shielded) go to the longer hold.
    if (!best || r.handShadowSeconds > best.handShadowSeconds || (r.handShadowSeconds === best.handShadowSeconds && r.handSeconds > best.handSeconds)) best = r
  })
  const b = best as RunSummary | null
  return {
    runs: runs.length,
    learnRuns: modes.filter((m) => m === "learn").length,
    assessRuns: modes.filter((m) => m === "assess").length,
    bestShare,
    assessPassed,
    bestHandSeconds: b ? b.handSeconds : 0,
    bestHandShadowSeconds: b ? b.handShadowSeconds : 0,
  }
}

/** One beam start (a cue: the doctor fires) and how long you took to get out of direct scatter. */
export interface CueResponse {
  mode: BeamMode
  tubeAngleDeg: number
  /** Seconds from beam on until you were safe (shadowed, or dose below warnDose); 0 = already safe; null = never during that beam. */
  seconds: number | null
}

/**
 * Pure: every off -> on beam transition in the samples is a cue. "Safe" = in a
 * shield's shadow or dose() below warnDose (the coach's warning level, so Assess
 * judges you by the same line the Learn coach used).
 */
export function cueResponses(samples: TrailSample[], warnDose: number): CueResponse[] {
  const out: CueResponse[] = []
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]
    if (!s.beamOn || (i > 0 && samples[i - 1].beamOn)) continue
    let seconds: number | null = null
    for (let j = i; j < samples.length && samples[j].beamOn; j++) {
      if (samples[j].shadowed || samples[j].dose < warnDose) {
        seconds = (j - i) * SAMPLE_DT
        break
      }
    }
    out.push({ mode: s.mode, tubeAngleDeg: s.tubeAngleDeg, seconds })
  }
  return out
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
