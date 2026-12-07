/**
 * Replay.ts — R4: plays a recorded run back. Pure: poseAt() interpolates the samples
 * (4 Hz) into a smooth pose; ReplayPlayer keeps the clock (1× / 2×).
 * Position, facing and shield pose are interpolated; beam, mode, C-arm angle and
 * holding switch at the sample they were recorded (they are events, not motion).
 * Must not: touch scene objects (UmbraMain drives the world from the pose).
 */
import { SAMPLE_DT, TrailSample } from "./Debrief"
import { BeamMode, DoseState } from "./Dose"

export const REPLAY_SPEEDS = [1, 2]

export interface ReplayPose {
  x: number
  z: number
  /** Facing, radians (0 = +z); null when the run has no facing (synthetic test runs). */
  yaw: number | null
  holding: boolean
  beamOn: boolean
  mode: BeamMode
  tubeAngleDeg: number
  /** Shield floor position, or null when not recorded. */
  shieldX: number | null
  shieldZ: number | null
  /** Seconds since this beam started (0 when off): drives the field's ripple. */
  sinceBeamStart: number
  /** Index of the sample at or before t. */
  index: number
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f
}

/** Shortest-way angle lerp (radians). */
function lerpAngle(a: number, b: number, f: number): number {
  let d = b - a
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return a + d * f
}

/** Run length in seconds (time of the last sample). */
export function runDuration(samples: TrailSample[]): number {
  return Math.max(0, samples.length - 1) * SAMPLE_DT
}

export function poseAt(samples: TrailSample[], t: number): ReplayPose {
  const n = samples.length
  const tt = Math.max(0, Math.min(runDuration(samples), t))
  const i = Math.min(n - 1, Math.floor(tt / SAMPLE_DT + 1e-6))
  const f = i >= n - 1 ? 0 : tt / SAMPLE_DT - i
  const a = samples[i]
  const b = samples[Math.min(n - 1, i + 1)]
  let start = i
  if (a.beamOn) while (start > 0 && samples[start - 1].beamOn) start--
  const hasYaw = a.yaw !== undefined && b.yaw !== undefined
  const hasShield = a.shieldX !== undefined && b.shieldX !== undefined && a.shieldZ !== undefined && b.shieldZ !== undefined
  return {
    x: lerp(a.x, b.x, f),
    z: lerp(a.z, b.z, f),
    yaw: hasYaw ? lerpAngle(a.yaw as number, b.yaw as number, f) : null,
    holding: a.holding,
    beamOn: a.beamOn,
    mode: a.mode,
    tubeAngleDeg: a.tubeAngleDeg,
    shieldX: hasShield ? lerp(a.shieldX as number, b.shieldX as number, f) : null,
    shieldZ: hasShield ? lerp(a.shieldZ as number, b.shieldZ as number, f) : null,
    sinceBeamStart: a.beamOn ? (i - start + f) * SAMPLE_DT : 0,
    index: i,
  }
}

/** The beam state the floor field shows at this pose (shields come from the live shield, moved to the pose). */
export function poseState(p: ReplayPose, shields: DoseState["shields"]): DoseState {
  return { beamOn: p.beamOn, mode: p.mode, tubeAngleDeg: p.tubeAngleDeg, shields }
}

export class ReplayPlayer {
  readonly samples: TrailSample[]
  t: number = 0
  speed: number = REPLAY_SPEEDS[0]

  constructor(samples: TrailSample[]) {
    this.samples = samples
  }

  get duration(): number {
    return runDuration(this.samples)
  }

  get done(): boolean {
    return this.t >= this.duration
  }

  get progress(): number {
    return this.duration > 0 ? this.t / this.duration : 1
  }

  /** Cycle 1× → 2× → 1×. */
  toggleSpeed(): number {
    const k = REPLAY_SPEEDS.indexOf(this.speed)
    this.speed = REPLAY_SPEEDS[(k + 1) % REPLAY_SPEEDS.length]
    return this.speed
  }

  tick(dt: number): void {
    this.t = Math.min(this.duration, this.t + dt * this.speed)
  }

  pose(): ReplayPose {
    return poseAt(this.samples, this.t)
  }
}

/** "0:12 / 0:48" */
export function clockText(t: number, total: number): string {
  const f = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0")
  return f(t) + " / " + f(total)
}
