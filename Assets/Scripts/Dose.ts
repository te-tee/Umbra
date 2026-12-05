/**
 * Dose.ts — the ONE pure scatter model. Floor field, ring, trail, debrief and
 * LEAF tests all call dose(). No scene access, no side effects.
 *
 * Teaching model of RELATIVE scatter (never absolute µSv):
 *  Rule 1: tube (entrance) side up to ~10x hotter than the detector side; the
 *          hot lobe follows the tube (LAO -> operator side, RAO -> nurse side).
 *  Rule 2: inverse square from the patient (exact beyond R_MIN); cine = several x fluoro.
 *  Rule 3: shields only work in their shadow (2D segment test on the floor, x0.1 inside).
 *
 * Floor coordinates: x/z in cm, in the world-root frame. Operator side = -z
 * (far side of the table), nurse side = +z (user's side).
 */

export type BeamMode = "fluoro" | "cine"

/** A shield's footprint on the floor: a line segment from (ax,az) to (bx,bz), cm. */
export interface ShieldSegment {
  ax: number
  az: number
  bx: number
  bz: number
}

export interface DoseState {
  beamOn: boolean
  mode: BeamMode
  /** C-arm angle in degrees. + = LAO (tube swings to operator side, -z), - = RAO (tube to nurse side, +z). */
  tubeAngleDeg: number
  /** Rule 3: shields only work in their shadow. Optional; none = unshielded. */
  shields?: ShieldSegment[]
}

/** Scatter source on the floor plane: the patient's chest under the beam. */
export const ISO_X = -10
export const ISO_Z = -150

/** Below this distance the field is clamped (the patient/table occupy it). */
export const R_MIN_CM = 50
/** Peak tube-side vs detector-side ratio at a 90° tube angle. */
export const LOBE_MAX = 10
export const LOBE_POWER = 2
/** Cine dose rate relative to fluoro. */
export const CINE_FACTOR = 4

/** Normaliser so dose() = 1.0 at 100 cm, perpendicular to the tube axis, fluoro. */
const NORM = (100 * 100) / (1 + (LOBE_MAX - 1) * Math.pow(0.5, LOBE_POWER))

/**
 * Tube-side weighting for a floor point (independent of distance).
 * Returns 1 .. LOBE_MAX scaled to the tube angle.
 */
export function lobeFactor(x: number, z: number, tubeAngleDeg: number): number {
  const dx = x - ISO_X
  const dz = z - ISO_Z
  const r = Math.sqrt(dx * dx + dz * dz)
  // cos of the angle between the point direction and the operator side (-z)
  const towardOperator = r > 1e-6 ? -dz / r : 0
  const s = Math.sin((tubeAngleDeg * Math.PI) / 180) // +LAO: tube toward -z
  const w = (1 + towardOperator * s) / 2 // 0 = detector side, 1 = tube side
  return 1 + (LOBE_MAX - 1) * Math.pow(w, LOBE_POWER)
}

/** Relative scatter dose rate at floor point (x, z). 0 when the beam is off. */
export function dose(x: number, z: number, state: DoseState): number {
  if (!state.beamOn) return 0
  const dx = x - ISO_X
  const dz = z - ISO_Z
  const r = Math.max(Math.sqrt(dx * dx + dz * dz), R_MIN_CM)
  const modeFactor = state.mode === "cine" ? CINE_FACTOR : 1
  const shield = inShadow(x, z, state.shields) ? SHIELD_TRANSMISSION : 1
  return (NORM * lobeFactor(x, z, state.tubeAngleDeg) * modeFactor * shield) / (r * r)
}

/** Fraction of scatter that gets through a shield (0.1 = 90% cut; rule 3 needs >= 80%). */
export const SHIELD_TRANSMISSION = 0.1

/** True when the straight line from the scatter source to (x, z) crosses any shield (2D, floor plane). */
export function inShadow(x: number, z: number, shields?: ShieldSegment[]): boolean {
  if (!shields) return false
  for (const s of shields) {
    if (segmentsCross(ISO_X, ISO_Z, x, z, s.ax, s.az, s.bx, s.bz)) return true
  }
  return false
}

function cross(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
}

/** Proper segment intersection (touching endpoints count as crossing). */
export function segmentsCross(
  p1x: number, p1z: number, p2x: number, p2z: number,
  q1x: number, q1z: number, q2x: number, q2z: number,
): boolean {
  const d1 = cross(q1x, q1z, q2x, q2z, p1x, p1z)
  const d2 = cross(q1x, q1z, q2x, q2z, p2x, p2z)
  const d3 = cross(p1x, p1z, p2x, p2z, q1x, q1z)
  const d4 = cross(p1x, p1z, p2x, p2z, q2x, q2z)
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0)
}

/** Display mapping: relative dose -> 0..1 level on a log scale (shared by field + ring). */
export const LEVEL_LOW = 0.15
export const LEVEL_HIGH = 20
export function doseLevel(d: number): number {
  if (d <= LEVEL_LOW) return 0
  const t = Math.log(d / LEVEL_LOW) / Math.log(LEVEL_HIGH / LEVEL_LOW)
  return Math.min(1, Math.max(0, t))
}


/** The coach card's "you" chip (R2). Covered = a shield is between you and the scatter source. */
export type YouChipState = "ready" | "covered" | "low" | "exposed"
export interface YouChip {
  state: YouChipState
  /** Display level 0..1 (doseLevel of your dose); 0 unless exposed. */
  level: number
}

/**
 * Pure: chip for a person standing at floor point (x, z). Covered when your dose
 * with the shields is at most half of it without them (with one shield that is
 * exactly "in the shadow", x0.1). Unshielded but below exposedAt (the coach's
 * warning level, so chip and coach never disagree) -> "low". Beam off -> "ready".
 */
export function youChip(x: number, z: number, state: DoseState, exposedAt: number): YouChip {
  if (!state.beamOn) return { state: "ready", level: 0 }
  const d = dose(x, z, state)
  const open = dose(x, z, { beamOn: true, mode: state.mode, tubeAngleDeg: state.tubeAngleDeg })
  if (open > 0 && d / open <= 0.5) return { state: "covered", level: 0 }
  if (d < exposedAt) return { state: "low", level: 0 }
  return { state: "exposed", level: doseLevel(d) }
}

/** Isodose lines drawn on the floor: 2x and 4x the reference rate (1 m side-on, fluoro = 1). */
export const ISODOSE_LEVELS = [2, 4]
const ISODOSE_REF_CM = 100

/**
 * Distance from the source at which dose() equals `level` along the floor
 * direction `angleRad` (x = cos, z = sin). Null where there is no line: beam
 * off, inside the clamped table zone, or in a shield's shadow (kept empty).
 */
export function isodoseRadius(angleRad: number, level: number, state: DoseState): number | null {
  if (!state.beamOn) return null
  const cx = Math.cos(angleRad)
  const cz = Math.sin(angleRad)
  const open: DoseState = { beamOn: true, mode: state.mode, tubeAngleDeg: state.tubeAngleDeg }
  const ref = dose(ISO_X + cx * ISODOSE_REF_CM, ISO_Z + cz * ISODOSE_REF_CM, open)
  const r = ISODOSE_REF_CM * Math.sqrt(ref / level) // inverse square
  if (r < R_MIN_CM) return null
  if (inShadow(ISO_X + cx * r, ISO_Z + cz * r, state.shields)) return null
  return r
}

export interface FloorPoint {
  x: number
  z: number
}

/**
 * Border of one shield's shadow on the floor, as the polyline
 * [farA, A, B, farB]: A and B are the shield's ends, and each far point continues
 * the source's ray through that end to the square of half-size `halfSizeCm`
 * around the source. Same geometry as inShadow().
 */
export function shadowOutline(s: ShieldSegment, halfSizeCm: number): FloorPoint[] {
  const far = (x: number, z: number): FloorPoint => {
    const dx = x - ISO_X
    const dz = z - ISO_Z
    const reach = Math.max(Math.abs(dx), Math.abs(dz))
    const k = reach > 1e-6 ? Math.max(1, halfSizeCm / reach) : 1
    return { x: ISO_X + dx * k, z: ISO_Z + dz * k }
  }
  return [far(s.ax, s.az), { x: s.ax, z: s.az }, { x: s.bx, z: s.bz }, far(s.bx, s.bz)]
}
