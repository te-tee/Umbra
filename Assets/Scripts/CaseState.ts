/**
 * CaseState.ts — shared case state + the case timeline (plain data, no scene access).
 * Timeline: Fluoro (LAO 15, fluoro) -> LAO (LAO 30, cine) -> RAO cine (RAO 30, cine).
 * A step with a countdown first swings the C-arm, then fires its beam.
 * N3: both cine runs count down 3 s: time to let go of the hand and step behind the shield.
 * Owns: beam on/off, mode, tube angle, step index, phase timers, shields list.
 */
import { BeamMode, DoseState, ShieldSegment } from "./Dose"

export interface CaseStep {
  label: string // pedal label: "Next: <label>"
  angleDeg: number // + LAO, - RAO
  mode: BeamMode
  beamSeconds: number
  countdownSeconds: number // 0 = fire immediately
}

export const CASE_STEPS: CaseStep[] = [
  // Long enough to look down, walk and watch the ring change (play-test 2026-12-05: 6 s was too short).
  { label: "Fluoro", angleDeg: 15, mode: "fluoro", beamSeconds: 12, countdownSeconds: 0 },
  { label: "LAO", angleDeg: 30, mode: "cine", beamSeconds: 10, countdownSeconds: 3 },
  { label: "RAO cine", angleDeg: -30, mode: "cine", beamSeconds: 10, countdownSeconds: 3 },
]

export type Phase = "ready" | "countdown" | "beam" | "done"

export class CaseState implements DoseState {
  beamOn: boolean = false
  mode: BeamMode = "fluoro"
  tubeAngleDeg: number = CASE_STEPS[0].angleDeg
  shields: ShieldSegment[] = []
  phase: Phase = "ready"
  /** Index of the step the pedal will run next (or is running). */
  stepIndex: number = 0
  /** Seconds since the current beam started (0 when off). */
  beamElapsed: number = 0
  /** Seconds left in the countdown phase. */
  countdownLeft: number = 0

  get step(): CaseStep {
    return CASE_STEPS[Math.min(this.stepIndex, CASE_STEPS.length - 1)]
  }

  get pedalReady(): boolean {
    return this.phase === "ready"
  }

  /** Pedal tap. Returns true if the step started (countdown or beam). */
  pressPedal(): boolean {
    if (this.phase !== "ready") return false
    const s = this.step
    if (s.countdownSeconds > 0) {
      this.phase = "countdown"
      this.countdownLeft = s.countdownSeconds
    } else {
      this.fire()
    }
    return true
  }

  private fire(): void {
    const s = this.step
    this.phase = "beam"
    this.beamOn = true
    this.mode = s.mode
    this.tubeAngleDeg = s.angleDeg
    this.beamElapsed = 0
  }

  /** Advance time. Returns the event that happened this frame, if any. */
  tick(dt: number): "beamStart" | "beamEnd" | "caseEnd" | null {
    if (this.phase === "countdown") {
      this.countdownLeft -= dt
      if (this.countdownLeft <= 0) {
        this.countdownLeft = 0
        this.fire()
        return "beamStart"
      }
      return null
    }
    if (this.phase === "beam") {
      this.beamElapsed += dt
      if (this.beamElapsed >= this.step.beamSeconds) {
        this.beamOn = false
        this.beamElapsed = 0
        this.stepIndex++
        this.phase = this.stepIndex >= CASE_STEPS.length ? "done" : "ready"
        return this.phase === "done" ? "caseEnd" : "beamEnd"
      }
    }
    return null
  }

  /** Back to step 1 (Retry, M4). Shields stay where they are. */
  reset(): void {
    this.beamOn = false
    this.phase = "ready"
    this.stepIndex = 0
    this.beamElapsed = 0
    this.countdownLeft = 0
    this.mode = CASE_STEPS[0].mode
    this.tubeAngleDeg = CASE_STEPS[0].angleDeg
  }
}

