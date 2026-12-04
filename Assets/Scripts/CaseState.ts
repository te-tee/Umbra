/**
 * CaseState.ts — shared case state (plain data, no scene access).
 * Owns: beam on/off, mode, tube angle, the running step timer.
 * M2: a single fluoro step. M3 adds the fluoro -> LAO -> RAO cine timeline.
 */
import { BeamMode, DoseState } from "./Dose"

export class CaseState implements DoseState {
  beamOn: boolean = false
  mode: BeamMode = "fluoro"
  tubeAngleDeg: number = 30
  /** Seconds since the current beam started (0 when off). */
  beamElapsed: number = 0
  private beamDuration: number = 0

  /** Start a beam run for `seconds`. Ignored while a beam is already running. */
  startBeam(seconds: number): boolean {
    if (this.beamOn) return false
    this.beamOn = true
    this.beamElapsed = 0
    this.beamDuration = seconds
    return true
  }

  /** Advance time. Returns true on the frame the beam stops. */
  tick(dt: number): boolean {
    if (!this.beamOn) return false
    this.beamElapsed += dt
    if (this.beamElapsed >= this.beamDuration) {
      this.beamOn = false
      this.beamElapsed = 0
      return true
    }
    return false
  }
}
