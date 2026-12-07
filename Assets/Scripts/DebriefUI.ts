/**
 * DebriefUI.ts — the debrief card (its text lives here, Hard Rule 3). R2 play-test
 * rewrite: what happened, what to fix, nothing else.
 *   run label      "Run 3 · Learn" / "Run 4 · Assess"
 *   verdict        "Low dose, but the patient was alone."
 *   gear line      "No lead glasses: your eyes got all of it." (R3a, only if something was skipped)
 *   two rings      Your dose (% of standing at the bed) · Comforted between runs (s) with
 *                  "Hand during beam: 0 s ✓" under it (N3: comfort with the beam off, never during it)
 *   next line      "Fix: when they ask, comfort them between runs."
 *   buttons        Learn again · Assess · Finish: equal size, equal gaps and edge insets (Polish 1);
 *                  Sources is a small "Sources ⓘ" chip in the top-right corner
 * R3b Assess debrief: headline = Pass / Try again naming what is missing (assessResult), and one line per
 * cue ("RAO cine: out of direct scatter in 1.8 s") in place of the next line.
 * Must not: compute dose or debrief maths (takes a ready DebriefView from Debrief.ts).
 */
import { AMBER_TEXT, BTN_HH, CARD_INSET, Card, CardButton, RIM, RingStat, TEXT, TEXT_DIM, TYPE } from "./CardUI"
import { AssessResult, COMFORT_MIN_S, CueResponse, LOW_SHARE, Verdict } from "./Debrief"
import { Gear } from "./GearRack"
import { AMBER, MAGENTA, lerpColor } from "./MeshKit"

/** Everything the card shows, already computed by Debrief.ts. */
export type RunMode = "learn" | "assess"

export interface DebriefView {
  runIndex: number // 0 = first try
  mode: RunMode
  verdict: Verdict
  /** Your dose as a share of standing unshielded at the bed (0..1+). */
  share: number
  /** First try's share; null on the first try. */
  firstShare: number | null
  /** N3: seconds holding the hand with the beam off / on. */
  comfortSeconds: number
  handBeamSeconds: number
  /** What the nurse put on in Prep (R3a). */
  gear: Gear
  /** R3b, Assess runs only: the target result and one response per cue. */
  pass: boolean
  result: AssessResult
  cues: CueResponse[]
}

/** Assess headline: Pass, or Try again naming what was missing. */
export function passText(r: AssessResult): string {
  switch (r) {
    case "pass":
      return "Pass: you comforted them\nbetween runs, shielded in the beam."
    case "handInBeam":
      return "Try again: you held the hand\nwith the beam on. Let go first."
    case "short":
      return "Try again: the patient asked for you.\nComfort them while the beam is off."
    case "exposed":
      return "Try again: on the countdown,\nstep behind the shield."
  }
}


export function cueName(c: CueResponse): string {
  if (c.mode === "fluoro") return "Fluoro"
  return (c.tubeAngleDeg >= 0 ? "LAO" : "RAO") + " cine"
}

/** "RAO cine: out of direct scatter in 1.8 s". */
export function cueText(c: CueResponse): string {
  const name = cueName(c) + ": "
  if (c.seconds === null) return name + "stayed in direct scatter"
  if (c.seconds === 0) return name + "already out of direct scatter"
  return name + "out of direct scatter in " + c.seconds.toFixed(1) + " s"
}

/** The most important skipped item, or "" when fully gowned. Eyes first: the apron never covers them. */
export function gearLine(g: Gear): string {
  if (!g.glasses) return "No lead glasses: your eyes got all of it."
  if (!g.apron) return "No apron: your body got all of it."
  if (!g.collar) return "No thyroid collar: your thyroid got all of it."
  if (!g.badge) return "No badge: this dose went unrecorded."
  return ""
}

/** "4%"; below 1% "<1%" so a tiny dose never reads "0%". */
export function pctText(share: number): string {
  const p = share * 100
  return p > 0 && p < 1 ? "<1%" : Math.round(p) + "%"
}

export function runLabel(runIndex: number, mode: RunMode): string {
  return (runIndex === 0 ? "First try" : "Run " + (runIndex + 1)) + " · " + (mode === "assess" ? "Assess" : "Learn")
}

export function verdictText(v: Verdict): string {
  switch (v) {
    case "comforted":
      return "You comforted them between\nruns, then shielded up."
    case "comfortedExposed":
      return "You comforted them, but\nnot from behind the shield."
    case "handInBeam":
      return "You held their hand\nwith the beam on."
    case "aloneLow":
      return "Low dose, but the\npatient was alone."
    case "aloneHigh":
      return "High dose, and the\npatient was alone."
  }
}

/** One actionable line: what to do on the next run (Learn debrief). */
export function nextText(v: Verdict): string {
  switch (v) {
    case "comforted":
      return "Next: prove it in Assess,\nwithout the field or the coach."
    case "comfortedExposed":
      return "Fix: on the countdown, let go and\nstep behind the shield."
    case "handInBeam":
      return "Fix: comfort them while the beam is off;\nlet go and shield up on the countdown."
    case "aloneLow":
      return "Fix: when they ask, comfort them\nbetween runs, while the beam is off."
    case "aloneHigh":
      return "Fix: step back or get behind\nthe shield while the beam is on."
  }
}

/** "Hand during beam: 0 s ✓" (the goal) or "Hand during beam: 2 s ✗". Rounded up so any beam hold shows. */
export function handBeamSub(handBeamSeconds: number): string {
  return handBeamSeconds <= 0 ? "Hand during beam: 0 s ✓" : "Hand during beam: " + Math.ceil(handBeamSeconds) + " s ✗"
}

/** "4 s ✓" once comfort reaches minSeconds, else "1 s". */
export function comfortNumber(comfortSeconds: number, minSeconds: number): string {
  return Math.round(comfortSeconds) + " s" + (comfortSeconds >= minSeconds ? " ✓" : "")
}

/** Card half-size; button row and Sources chip layout (Polish 1). */
const CARD_HW = 34
const CARD_HH = 30
const BTN_INSET = CARD_INSET
/** (2 * CARD_HW - 4 * BTN_INSET) / 3 buttons / 2 = equal thirds between the insets. */
const BTN_HW = (2 * CARD_HW - 4 * BTN_INSET) / 6
const CHIP_HW = 6.5
const CHIP_HH = 2.4

export class DebriefUI {
  readonly card: Card
  private label: Text
  private headline: Text
  private gearText: Text
  private next: Text
  private ringDose: RingStat
  private ringHand: RingStat
  private retryButton: CardButton
  private assessButton: CardButton
  private sourcesButton: CardButton
  /** R4: replay the last run (top-left chip, mirrors Sources). */
  private replayButton: CardButton
  private onReplay: () => void
  private finishButton: CardButton
  private onRetry: (mode: RunMode) => void
  private onSources: () => void
  private onFinish: () => void
  /** Last strings shown (for tests). */
  lastVerdictText: string = ""
  lastNextText: string = ""
  lastGearText: string = ""
  /** Assess only: "" on Learn debriefs. */
  lastPassText: string = ""
  lastCueTexts: string[] = []
  /** Ring numbers + sub-lines shown: [dose, hand] (for tests). */
  lastStats: { number: string; sub: string }[] = []

  constructor(parent: SceneObject, material: Material, onRetry: (mode: RunMode) => void, onSources: () => void, onFinish: () => void, onReplay: () => void = () => {}) {
    this.onRetry = onRetry
    this.onSources = onSources
    this.onFinish = onFinish
    this.onReplay = onReplay
    this.card = new Card(parent, "Debrief", material, CARD_HW, CARD_HH)
    const m = this.card.material
    this.label = this.card.text("DebriefLabel", TYPE.label, new vec3(0, 25.5, 1), "", TEXT_DIM)
    this.headline = this.card.text("DebriefVerdict", TYPE.headline, new vec3(0, 16.5, 1))
    this.gearText = this.card.text("DebriefGear", TYPE.small, new vec3(0, 9.5, 1), "", AMBER_TEXT)
    this.ringDose = new RingStat(this.card.node, m, "RingDose", new vec3(-13, 1.5, 1))
    this.ringHand = new RingStat(this.card.node, m, "RingHand", new vec3(13, 1.5, 1))
    this.next = this.card.text("DebriefNext", TYPE.chip, new vec3(0, -15, 1))
    // Three equal buttons: the card edge inset (from the bottom too) equals the gap between buttons.
    const bx = (i: number) => -CARD_HW + BTN_INSET + BTN_HW + i * (2 * BTN_HW + BTN_INSET)
    const by = -CARD_HH + BTN_INSET + BTN_HH
    this.retryButton = this.card.button("RetryButton", "Learn again", new vec3(bx(0), by, 1), BTN_HW, BTN_HH, false)
    this.assessButton = this.card.button("AssessButton", "Assess", new vec3(bx(1), by, 1), BTN_HW, BTN_HH)
    this.finishButton = this.card.button("FinishButton", "Finish", new vec3(bx(2), by, 1), BTN_HW, BTN_HH, false)
    // Sources: a small chip in the top-right corner, same inset as the buttons (name kept for LEAF).
    this.sourcesButton = this.card.button("SourcesButton", "Sources ⓘ", new vec3(CARD_HW - BTN_INSET - CHIP_HW, CARD_HH - BTN_INSET - CHIP_HH, 1), CHIP_HW, CHIP_HH, false, TYPE.label)
    this.replayButton = this.card.button("ReplayButton", "Replay", new vec3(-CARD_HW + BTN_INSET + CHIP_HW, CARD_HH - BTN_INSET - CHIP_HH, 1), CHIP_HW, CHIP_HH, false, TYPE.label)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.retryButton.bind(() => {
      if (this.visible) this.onRetry("learn")
    })
    this.assessButton.bind(() => {
      if (this.visible) this.onRetry("assess")
    })
    this.replayButton.bind(() => {
      if (this.visible) this.onReplay()
    })
    this.sourcesButton.bind(() => {
      if (this.visible) this.onSources()
    })
    this.finishButton.bind(() => {
      if (this.visible) this.onFinish()
    })
    this.hide()
  }

  get visible(): boolean {
    return this.card.visible
  }

  /** userWorld/userForward from the camera; card stays where it was placed. */
  show(v: DebriefView, userWorld: vec3, userForward: vec3): void {
    const assess = v.mode === "assess"
    this.label.text = runLabel(v.runIndex, v.mode)
    this.lastVerdictText = verdictText(v.verdict)
    this.lastPassText = assess ? passText(v.result) : ""
    this.headline.text = assess ? this.lastPassText : this.lastVerdictText
    this.lastGearText = gearLine(v.gear)
    // One line under the headline: a skipped item (amber), else nothing.
    this.gearText.text = this.lastGearText
    this.gearText.textFill.color = AMBER_TEXT

    const doseNum = pctText(v.share)
    const doseSub = v.firstShare === null ? "of standing at the bed" : "first try: " + pctText(v.firstShare)
    // Low share stays a quiet arc; higher shares warm from amber to magenta.
    const t = Math.min(1, Math.max(0, (v.share - LOW_SHARE) / (1 - LOW_SHARE)))
    this.ringDose.set(Math.min(1, v.share), doseNum, "Your dose", v.share <= LOW_SHARE ? RIM : lerpColor(AMBER, MAGENTA, t), doseSub)

    const handNum = comfortNumber(v.comfortSeconds, COMFORT_MIN_S)
    const sub = handBeamSub(v.handBeamSeconds)
    // Full ring at COMFORT_MIN_S; magenta when the hand was held into the beam.
    this.ringHand.set(v.comfortSeconds / COMFORT_MIN_S, handNum, "Comforted between runs", v.handBeamSeconds > 0 ? MAGENTA : RIM, sub)
    this.lastStats = [
      { number: doseNum, sub: doseSub },
      { number: handNum, sub },
    ]

    this.lastNextText = nextText(v.verdict)
    this.lastCueTexts = assess ? v.cues.map(cueText) : []
    this.next.text = assess ? this.lastCueTexts.join("\n") : this.lastNextText
    this.next.size = assess ? TYPE.small : TYPE.chip
    this.next.getSceneObject().getTransform().setLocalPosition(new vec3(0, assess ? -13.5 : -15, 1)) // 3 cue lines need more room above the buttons
    this.card.showInFront(userWorld, userForward)
  }

  /** Bring the card back where it was (after Sources). */
  reopen(): void {
    this.card.reveal()
  }

  hide(): void {
    this.card.hide()
  }
}
