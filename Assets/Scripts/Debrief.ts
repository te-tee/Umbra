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
 *  - N3: comfort counts only with the beam off (attend, then get out before the
 *    next run); any hand time with the beam on is the mistake (AAPM 58, SHIELD).
 * Relative units only; the card never shows the total itself, only ratios/shares.
 */
import { BeamMode, DoseState, FloorPoint, ISO_X, ISO_Z, dose, doseLevel, inShadow } from "./Dose"

/** Where the nurse stands to hold the hand (PatientHand: HAND_X, ISO_Z + HAND_DZ + SPOT_OUT_CM). Reference for share. */
export const BEDSIDE_REF: FloorPoint = { x: -20, z: ISO_Z + 26 + 75 }
/** share at or below this = "low dose" (vs the hand circle: standing 2.5 m back ~17%, the start spot ~45%). */
export const LOW_SHARE = 0.25
/** Comfort counts as "answered the patient" from this many beam-off seconds (also the doctor's wait, UmbraMain). */
export const COMFORT_MIN_S = 3
/** Assess: at least this share of beam time in a shield's shadow ("mostly shielded", strict: Phyo 2026-12-06). */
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
  /** R4 replay: the rolling shield's floor position and the nurse's facing (radians, 0 = +z). Absent in synthetic test runs. */
  shieldX?: number
  shieldZ?: number
  yaw?: number
}

/** R4: what the replay needs beyond the position (shield pose and facing). */
export interface PoseExtra {
  shieldX: number
  shieldZ: number
  yaw: number
}

export type Zone = "at the table edge" | "near the table" | "back from the table"

export function zoneOf(x: number, z: number): Zone {
  const r = Math.sqrt((x - ISO_X) * (x - ISO_X) + (z - ISO_Z) * (z - ISO_Z))
  if (r < 100) return "at the table edge"
  if (r < 180) return "near the table"
  return "back from the table"
}

export function sampleAt(x: number, z: number, state: DoseState, holding: boolean = false, extra: PoseExtra | null = null): TrailSample {
  const shadowed = inShadow(x, z, state.shields)
  const s: TrailSample = { x, z, dose: dose(x, z, state), beamOn: state.beamOn, mode: state.mode, tubeAngleDeg: state.tubeAngleDeg, holding, shadowed }
  if (extra) {
    s.shieldX = extra.shieldX
    s.shieldZ = extra.shieldZ
    s.yaw = extra.yaw
  }
  return s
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
  /** Beam-off seconds holding the patient's hand (the right time to comfort). */
  comfortSeconds: number
  /** Beam-on seconds holding the hand (should be 0). */
  handBeamSeconds: number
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
  let comfort = 0
  let handBeam = 0
  let beam = 0
  let shadowed = 0
  const map: { [k: string]: { zone: Zone; mode: BeamMode; n: number; dose: number } } = {}
  for (const s of samples) {
    total += s.dose * SAMPLE_DT
    refTotal += dose(ref.x, ref.z, { beamOn: s.beamOn, mode: s.mode, tubeAngleDeg: s.tubeAngleDeg }) * SAMPLE_DT
    if (doseLevel(s.dose) >= RED_LEVEL) red++
    if (s.beamOn) {
      beam++
      if (s.shadowed) shadowed++
    }
    if (s.holding) {
      if (s.beamOn) handBeam++
      else comfort++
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
    comfortSeconds: comfort * SAMPLE_DT,
    handBeamSeconds: handBeam * SAMPLE_DT,
    beamSeconds: beam * SAMPLE_DT,
    shadowSeconds: shadowed * SAMPLE_DT,
    refTotal,
    share: refTotal > 0 ? total / refTotal : 0,
    biggest: groups.length > 0 ? groups[0] : null,
    groups,
  }
}

/** The run's lesson: comforted between runs, held the hand into the beam, or left the patient alone. */
export type Verdict = "comforted" | "comfortedExposed" | "handInBeam" | "aloneLow" | "aloneHigh"

/** Same lines as assessResult(), so a Learn "comforted" means the run would pass Assess. */
export function verdict(r: RunSummary): Verdict {
  if (r.handBeamSeconds > 0) return "handInBeam"
  if (r.comfortSeconds >= COMFORT_MIN_S) return shieldedFraction(r) >= SHIELDED_FRACTION ? "comforted" : "comfortedExposed"
  return r.share <= LOW_SHARE ? "aloneLow" : "aloneHigh"
}

/** Share of beam time in a shield's shadow (1 when there was no beam). */
export function shieldedFraction(r: RunSummary): number {
  return r.beamSeconds > 0 ? r.shadowSeconds / r.beamSeconds : 1
}

/**
 * N3 Assess target (replaces "held >= 6 s, 70% shielded"): comforted >= COMFORT_MIN_S with the
 * beam off, 0 s hand during beam, and >= SHIELDED_FRACTION of beam time in a shield's shadow.
 * Order = what to fix first: hand in the beam, then the patient, then the shield.
 */
export type AssessResult = "pass" | "handInBeam" | "short" | "exposed"

export function assessResult(r: RunSummary): AssessResult {
  if (r.handBeamSeconds > 0) return "handInBeam"
  if (r.comfortSeconds < COMFORT_MIN_S) return "short"
  return shieldedFraction(r) >= SHIELDED_FRACTION ? "pass" : "exposed"
}

export function assessPass(r: RunSummary): boolean {
  return assessResult(r) === "pass"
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
  /** Longest comfort time over runs with 0 s hand during beam (0 when none). */
  bestComfortSeconds: number
}

export function sessionSummary(runs: RunSummary[], modes: ("learn" | "assess")[]): SessionSummary {
  let bestShare: number | null = null
  let assessPassed: boolean | null = null
  let bestComfort = 0
  runs.forEach((r, i) => {
    if (r.refTotal > 0 && (bestShare === null || r.share < bestShare)) bestShare = r.share
    if (modes[i] === "assess") assessPassed = assessPassed === true || assessPass(r)
    // Only the right kind of comfort counts: a run that also held the hand into the beam does not.
    if (r.handBeamSeconds <= 0) bestComfort = Math.max(bestComfort, r.comfortSeconds)
  })
  return {
    runs: runs.length,
    learnRuns: modes.filter((m) => m === "learn").length,
    assessRuns: modes.filter((m) => m === "assess").length,
    bestShare,
    assessPassed,
    bestComfortSeconds: bestComfort,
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
  tick(dt: number, x: number, z: number, state: DoseState, holding: boolean = false, extra: PoseExtra | null = null): void {
    if (!this.recording) return
    const run = this.current
    if (!run) return
    this.acc += dt
    while (this.acc >= SAMPLE_DT) {
      this.acc -= SAMPLE_DT
      if (run.length < MAX_SAMPLES) run.push(sampleAt(x, z, state, holding, extra))
    }
  }
}
