/**
 * Coach.ts — what the training coach says right now (pure: no scene access, no text).
 * The exposure warning is reactive and shows on EVERY run: beam on, not in a
 * shield's shadow, and dose() at least WARN_DOSE where you stand. Proactive
 * instructions show only on the coached run (the first try); the retry is
 * uncoached so the debrief ratio shows what you kept (Phyo, 2026-12-05).
 * Step counts come from dose() and inverse square, never from a fixed table.
 * N3: comfort the patient between runs (beam off), let go on the countdown; any hand
 * hold during the beam is a warning ("beamLetGo"), on every run.
 * Wording lives in CoachUI.ts (text only in *UI.ts).
 */
import { DoseState, ISO_X, ISO_Z, dose, inShadow } from "./Dose"

/** Warn at or above 2x the reference rate (fluoro, 1 m side-on): the outer floor line. */
export const WARN_DOSE = 2
/** A step back should bring you down to this (the reference rate). */
export const SAFE_DOSE = 1
export const STEP_CM = 60
/** Beyond this many steps, "get behind the shield" is the better advice. */
export const MAX_STEPS = 4

export type CoachId =
  | "none"
  | "warnStepBack" // direct scatter: step back N steps or shield
  | "warnShield" // direct scatter, too far to step out: get behind the shield
  | "beamLetGo" // N3: beam on while holding the hand / at the patient: let go, shield, talk from there
  | "beforeBeam" // the doctor is about to start: where to stand
  | "letGoCountdown" // N3: LAO cine coming: let go, step behind the shield
  | "cineCountdown" // RAO cine coming: the hot side swings to you
  | "armSwinging" // C-arm moving: the hot side follows the tube
  | "comfortNow" // N3: patient asks, beam off: comfort them now, between runs
  | "goodComfort" // N3: holding the hand with the beam off
  | "keepBack" // tube on the nurse's side, out of direct scatter but unshielded: don't go closer
  | "goodShadow" // in the shadow
  | "lowHere" // beam on, low scatter, tube on the doctor's side
  | "gownUp" // R3a Prep: put on the gear from the rack (set by main, not by coach())

export interface CoachInput {
  state: DoseState
  phase: "ready" | "countdown" | "beam" | "done"
  /** True once Start is pressed and before the debrief. */
  running: boolean
  userX: number
  userZ: number
  handActive: boolean
  holding: boolean
  swinging: boolean
  /** First run = coached; later runs get warnings only. */
  coached: boolean
  /** N3: the red edge pulse is on (beam fired while at the patient). */
  edgeWarning?: boolean
}

export interface CoachAdvice {
  id: CoachId
  warn: boolean
  /** Steps back needed to reach SAFE_DOSE (warnStepBack only). */
  steps: number
  /** dose() where you stand (0 when the beam is off). */
  dose: number
}

/** RAO swings the tube to the nurse's (+z) side: the hottest time for the nurse (rule 1). */
export function nurseSideHot(state: DoseState): boolean {
  return state.tubeAngleDeg < 0
}

/** Steps (STEP_CM each) straight away from the source until dose() <= SAFE_DOSE (inverse square). */
export function stepsToSafety(x: number, z: number, here: number): number {
  if (here <= SAFE_DOSE) return 0
  const r = Math.sqrt((x - ISO_X) * (x - ISO_X) + (z - ISO_Z) * (z - ISO_Z))
  const need = r * Math.sqrt(here / SAFE_DOSE)
  return Math.max(1, Math.ceil((need - r) / STEP_CM))
}

export function coach(input: CoachInput): CoachAdvice {
  const { state, userX, userZ } = input
  const here = dose(userX, userZ, state)
  const shadowed = inShadow(userX, userZ, state.shields)
  const out = (id: CoachId, warn: boolean = false, steps: number = 0): CoachAdvice => ({ id, warn, steps, dose: here })
  if (!input.running) return out("none")

  if (state.beamOn && (input.holding || input.edgeWarning)) return out("beamLetGo", true)
  if (state.beamOn && !shadowed && here >= WARN_DOSE) {
    const steps = stepsToSafety(userX, userZ, here)
    return steps > MAX_STEPS ? out("warnShield", true) : out("warnStepBack", true, steps)
  }
  if (!input.coached) return out("none")

  const hot = nurseSideHot(state)
  if (input.phase === "countdown") return out(hot ? "cineCountdown" : "letGoCountdown")
  if (input.swinging) return out("armSwinging")
  if (input.phase === "ready" && input.holding) return out("goodComfort")
  if (input.phase === "ready" && input.handActive) return out("comfortNow")
  if (state.beamOn && shadowed) return out("goodShadow")
  if (state.beamOn) return out(hot ? "keepBack" : "lowHere")
  if (input.phase === "ready") return out("beforeBeam")
  return out("none")
}
