/**
 * FinishUI.ts — the session's end card (Finish on the debrief). Closes the loop
 * instead of repeating cases forever: what you did, your best result, your notes,
 * and Start over (a fresh session for the next person). Wording lives here.
 *   label      "Session complete"
 *   headline   "3 runs · Assess: Pass"
 *   two lines  best dose (% of standing at the bed) · best hand hold (shielded part)
 *   notes      newest 3 notes, or "No notes this session."
 *   footnote   how to close the Lens
 *   button     Start over
 * Must not: compute anything (takes a SessionSummary from Debrief.ts).
 */
import { Card, CardButton, TEXT, TEXT_DIM, TYPE } from "./CardUI"
import { SessionSummary } from "./Debrief"
import { pctText } from "./DebriefUI"
import { Note, clip } from "./Notes"

const ROWS = 3

export function runsText(n: number): string {
  return n === 1 ? "1 run" : n + " runs"
}

export function assessText(p: boolean | null): string {
  return p === null ? "Assess: not tried" : p ? "Assess: Pass" : "Assess: not passed yet"
}

export function finishHeadline(s: SessionSummary): string {
  return runsText(s.runs) + " · " + assessText(s.assessPassed)
}

export function bestDoseText(s: SessionSummary): string {
  return s.bestShare === null ? "Best dose: no beam yet" : "Best dose: " + pctText(s.bestShare) + " of standing at the bed"
}

export function bestHandText(s: SessionSummary): string {
  if (s.bestHandSeconds <= 0) return "Hand held: never"
  return "Best hand hold: " + Math.round(s.bestHandSeconds) + " s, " + Math.round(s.bestHandShadowSeconds) + " s shielded"
}

export const CLOSE_HINT = "Close the Lens any time from the Specs system menu."

export class FinishUI {
  readonly card: Card
  private headline: Text
  private dose: Text
  private hand: Text
  private rows: Text[] = []
  private startButton: CardButton
  private onStartOver: () => void
  /** Last lines shown: [headline, dose, hand, ...note rows] (for tests). */
  lastLines: string[] = []

  constructor(parent: SceneObject, material: Material, onStartOver: () => void) {
    this.onStartOver = onStartOver
    this.card = new Card(parent, "Finish", material, 34, 30)
    this.card.text("FinishLabel", TYPE.label, new vec3(0, 25.5, 1), "Session complete", TEXT_DIM)
    this.headline = this.card.text("FinishHeadline", TYPE.title - 8, new vec3(0, 19, 1))
    this.dose = this.card.text("FinishDose", TYPE.chip, new vec3(0, 11.5, 1))
    this.hand = this.card.text("FinishHand", TYPE.chip, new vec3(0, 7, 1))
    this.card.text("FinishNotesLabel", TYPE.label, new vec3(0, 1, 1), "Your notes", TEXT_DIM)
    for (let i = 0; i < ROWS; i++) this.rows.push(this.card.text("FinishNote" + i, TYPE.label + 4, new vec3(0, -3.5 - i * 4, 1)))
    this.card.text("FinishHint", TYPE.label, new vec3(0, -17.5, 1), CLOSE_HINT, TEXT_DIM)
    this.startButton = this.card.button("StartOverButton", "Start over", new vec3(0, -24.5, 1), 11)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.startButton.bind(() => {
      if (this.visible) this.onStartOver()
    })
    this.hide()
  }

  get visible(): boolean {
    return this.card.visible
  }

  show(s: SessionSummary, notes: Note[], userWorld: vec3, userForward: vec3): void {
    this.headline.text = finishHeadline(s)
    this.dose.text = bestDoseText(s)
    this.hand.text = bestHandText(s)
    const newest = notes.slice().reverse().slice(0, ROWS)
    for (let i = 0; i < ROWS; i++) {
      this.rows[i].text = i < newest.length ? "- " + clip(newest[i].text, 44) : i === 0 ? "No notes this session." : ""
      this.rows[i].textFill.color = newest.length > 0 ? TEXT : TEXT_DIM
    }
    this.lastLines = [this.headline.text, this.dose.text, this.hand.text, ...this.rows.map((r) => r.text).filter((t) => t.length > 0)]
    this.card.showInFront(userWorld, userForward)
  }

  hide(): void {
    this.card.hide()
  }
}
