/**
 * DebriefUI.ts — the debrief card (its text lives here, Hard Rule 3). R2 play-test
 * rewrite: what happened, what to fix, nothing else.
 *   run label      "Run 3 · Learn" / "Run 4 · Assess"
 *   verdict        "Low dose, but the patient was alone."
 *   gear line      "No lead glasses: your eyes got all of it." (R3a, only if something was skipped)
 *                  else the RAO tip "You let go for RAO cine: behind the shield you could stay."
 *   two rings      Your dose (% of standing at the bed) · Hand held (s, shielded part)
 *   next line      "Fix: when they ask, shield up and take the hand from the shadow."
 *   buttons        Learn again · Assess · Sources · Finish (ends the session: summary card)
 * R3b Assess debrief: headline = Pass / Try again naming what is missing (assessResult), and one line per
 * cue ("RAO cine: out of direct scatter in 1.8 s") in place of the next line.
 * Must not: compute dose or debrief maths (takes a ready DebriefView from Debrief.ts).
 */
import { AMBER_TEXT, Card, CardButton, RIM, RingStat, TEXT, TEXT_DIM, TYPE } from "./CardUI"
import { AssessResult, CueResponse, LOW_SHARE, Verdict } from "./Debrief"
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
  handSeconds: number
  handShadowSeconds: number
  /** What the nurse put on in Prep (R3a). */
  gear: Gear
  /** R3b, Assess runs only: the target result and one response per cue. */
  pass: boolean
  result: AssessResult
  cues: CueResponse[]
  /** Held the hand but let go for the RAO beam (tip line). */
  letGo: boolean
}

/** Assess headline: Pass, or Try again naming what was missing. */
export function passText(r: AssessResult): string {
  switch (r) {
    case "pass":
      return "Pass: you held their hand\nfrom the shadow."
    case "short":
      return "Try again: the patient asked for you.\nTake the hand from the shadow."
    case "exposed":
      return "Try again: you held the hand\nin the scatter. Shield first."
  }
}

export const LET_GO_TIP = "You let go for RAO cine: behind the shield you could stay."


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
    case "handShadow":
      return "You held their hand\nfrom the shadow."
    case "handExposed":
      return "You held their hand,\nbut in the scatter."
    case "aloneLow":
      return "Low dose, but the\npatient was alone."
    case "aloneHigh":
      return "High dose, and the\npatient was alone."
  }
}

/** One actionable line: what to do on the next run (Learn debrief). */
export function nextText(v: Verdict): string {
  switch (v) {
    case "handShadow":
      return "Next: prove it in Assess,\nwithout the field or the coach."
    case "handExposed":
      return "Fix: put the shield between you and\nthe patient first, then take the hand."
    case "aloneLow":
      return "Fix: when they ask, shield up and\ntake the hand from the shadow."
    case "aloneHigh":
      return "Fix: step back or get behind\nthe shield while the beam is on."
  }
}

export function handSub(handSeconds: number, shadowSeconds: number): string {
  return handSeconds <= 0 ? "not held" : Math.round(shadowSeconds) + " s of it shielded"
}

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
  private finishButton: CardButton
  private onRetry: (mode: RunMode) => void
  private onSources: () => void
  private onFinish: () => void
  /** Last strings shown (for tests). */
  lastVerdictText: string = ""
  lastNextText: string = ""
  lastGearText: string = ""
  /** RAO let-go tip shown ("" when not). */
  lastTipText: string = ""
  /** Assess only: "" on Learn debriefs. */
  lastPassText: string = ""
  lastCueTexts: string[] = []
  /** Ring numbers + sub-lines shown: [dose, hand] (for tests). */
  lastStats: { number: string; sub: string }[] = []

  constructor(parent: SceneObject, material: Material, onRetry: (mode: RunMode) => void, onSources: () => void, onFinish: () => void) {
    this.onRetry = onRetry
    this.onSources = onSources
    this.onFinish = onFinish
    this.card = new Card(parent, "Debrief", material, 34, 30)
    const m = this.card.material
    this.label = this.card.text("DebriefLabel", TYPE.label, new vec3(0, 25.5, 1), "", TEXT_DIM)
    this.headline = this.card.text("DebriefVerdict", TYPE.title - 8, new vec3(0, 18.5, 1))
    this.gearText = this.card.text("DebriefGear", TYPE.label + 2, new vec3(0, 11, 1), "", AMBER_TEXT)
    this.ringDose = new RingStat(this.card.node, m, "RingDose", new vec3(-13, 0, 1))
    this.ringHand = new RingStat(this.card.node, m, "RingHand", new vec3(13, 0, 1))
    this.next = this.card.text("DebriefNext", TYPE.chip, new vec3(0, -16.5, 1))
    this.retryButton = this.card.button("RetryButton", "Learn again", new vec3(-22.5, -24.5, 1), 10.5, 4, false)
    this.assessButton = this.card.button("AssessButton", "Assess", new vec3(-4, -24.5, 1), 7.5)
    this.sourcesButton = this.card.button("SourcesButton", "Sources", new vec3(12, -24.5, 1), 7, 3.2, false)
    this.finishButton = this.card.button("FinishButton", "Finish", new vec3(26.5, -24.5, 1), 6.5, 3.2, false)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.retryButton.bind(() => {
      if (this.visible) this.onRetry("learn")
    })
    this.assessButton.bind(() => {
      if (this.visible) this.onRetry("assess")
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
    // One line under the headline: a skipped item (amber) beats the RAO tip (off-white).
    this.lastTipText = this.lastGearText === "" && v.letGo ? LET_GO_TIP : ""
    this.gearText.text = this.lastGearText || this.lastTipText
    this.gearText.textFill.color = this.lastGearText ? AMBER_TEXT : TEXT

    const doseNum = pctText(v.share)
    const doseSub = v.firstShare === null ? "of standing at the bed" : "first try: " + pctText(v.firstShare)
    // Low share stays a quiet arc; higher shares warm from amber to magenta.
    const t = Math.min(1, Math.max(0, (v.share - LOW_SHARE) / (1 - LOW_SHARE)))
    this.ringDose.set(Math.min(1, v.share), doseNum, "Your dose", v.share <= LOW_SHARE ? RIM : lerpColor(AMBER, MAGENTA, t), doseSub)

    const handNum = Math.round(v.handSeconds) + " s"
    const sub = handSub(v.handSeconds, v.handShadowSeconds)
    this.ringHand.set(v.handSeconds > 0 ? v.handShadowSeconds / v.handSeconds : 0, handNum, "Hand held", RIM, sub)
    this.lastStats = [
      { number: doseNum, sub: doseSub },
      { number: handNum, sub },
    ]

    this.lastNextText = nextText(v.verdict)
    this.lastCueTexts = assess ? v.cues.map(cueText) : []
    this.next.text = assess ? this.lastCueTexts.join("\n") : this.lastNextText
    this.next.size = assess ? TYPE.label + 2 : TYPE.chip
    this.next.getSceneObject().getTransform().setLocalPosition(new vec3(0, assess ? -15 : -16.5, 1)) // 3 cue lines need more room above the buttons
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
