/**
 * Dose.ts — the ONE pure scatter model. Floor field, ring, trail, debrief and
 * LEAF tests all call dose(). No scene access, no side effects.
 *
 * Teaching model of RELATIVE scatter (never absolute µSv):
 *  Rule 1: tube (entrance) side up to ~10x hotter than the detector side; the
 *          hot lobe follows the tube (LAO -> operator side, RAO -> nurse side).
 *  Rule 2: inverse square from the patient (exact beyond R_MIN); cine = several x fluoro.
 *  Rule 3 (M3): shields only work in their shadow — hook reserved in DoseState.
 *
 * Floor coordinates: x/z in cm, in the world-root frame. Operator side = -z
 * (far side of the table), nurse side = +z (user's side).
 */

export type BeamMode = "fluoro" | "cine"

export interface DoseState {
  beamOn: boolean
  mode: BeamMode
  /** C-arm angle in degrees. + = LAO (tube swings to operator side, -z), - = RAO (tube to nurse side, +z). */
  tubeAngleDeg: number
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
  return (NORM * lobeFactor(x, z, state.tubeAngleDeg) * modeFactor) / (r * r)
}

/** Display mapping: relative dose -> 0..1 level on a log scale (shared by field + ring). */
export const LEVEL_LOW = 0.15
export const LEVEL_HIGH = 20
export function doseLevel(d: number): number {
  if (d <= LEVEL_LOW) return 0
  const t = Math.log(d / LEVEL_LOW) / Math.log(LEVEL_HIGH / LEVEL_LOW)
  return Math.min(1, Math.max(0, t))
}
