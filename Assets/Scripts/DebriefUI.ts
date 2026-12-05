/**
 * DebriefUI.ts — the debrief card (its text lives here, Hard Rule 3) with
 * Retry and Sources buttons. Placed once when shown (see CardUI).
 * Must not: compute dose or debrief maths (takes a ready DebriefView).
 */
import { AMBER_TEXT, Card, CardButton, WHITE } from "./CardUI"
import { CostGroup } from "./Debrief"

/** Everything the card shows, already computed by Debrief.ts. */
export interface DebriefView {
  runIndex: number // 0 = first try
  redSeconds: number
  handSeconds: number
  handShadowSeconds: number
  biggest: CostGroup | null
  /** Retry / first-try total; null on the first try. */
  ratio: number | null
}

export function ratioText(ratio: number): string {
  // 1 significant figure below 1x so small ratios never read "0.0x".
  const n = ratio >= 1 ? ratio.toFixed(1) : String(Number(ratio.toPrecision(1)))
  return "Retry: " + n + "× your first dose"
}

export function biggestText(b: CostGroup | null): string {
  if (!b) return "No scatter reached you."
  return "Biggest cost: " + Math.round(b.share * 100) + "% of your dose,\nfrom " + Math.round(b.seconds) + " s " + b.zone + " during " + b.mode
}

/** The human moment: time holding the patient's hand, and how much of it was shielded. */
export function handText(handSeconds: number, shadowSeconds: number): string {
  if (handSeconds <= 0) return "You didn't hold their hand\nwhile the beam was on."
  return "You held their hand for " + Math.round(handSeconds) + " s of beam,\n" + Math.round(shadowSeconds) + " s of it in the shadow."
}

export const APRON_LINE = "Apron cut ~95% of your body dose.\nYour eyes got all of it."

export class DebriefUI {
  readonly card: Card
  private title: Text
  private body: Text
  private ratio: Text
  private retryButton: CardButton
  private sourcesButton: CardButton
  private onRetry: () => void
  private onSources: () => void
  /** Last strings shown (for tests). */
  lastRatioText: string = ""
  lastBodyText: string = ""

  constructor(parent: SceneObject, material: Material, onRetry: () => void, onSources: () => void) {
    this.onRetry = onRetry
    this.onSources = onSources
    this.card = new Card(parent, "Debrief", material, 34, 28)
    this.title = this.card.text("DebriefTitle", 42, new vec3(0, 22.5, 1))
    this.body = this.card.text("DebriefBody", 28, new vec3(0, 3.5, 1))
    this.ratio = this.card.text("DebriefRatio", 36, new vec3(0, -13.5, 1))
    this.retryButton = this.card.button("RetryButton", "Retry", new vec3(-14, -22, 1), 12)
    this.sourcesButton = this.card.button("SourcesButton", "Sources", new vec3(14, -22, 1), 12, 4, false)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.retryButton.bind(() => {
      if (this.visible) this.onRetry()
    })
    this.sourcesButton.bind(() => {
      if (this.visible) this.onSources()
    })
    this.hide()
  }

  get visible(): boolean {
    return this.card.visible
  }

  /** userWorld/userForward from the camera; card stays where it was placed. */
  show(v: DebriefView, userWorld: vec3, userForward: vec3): void {
    this.title.text = v.runIndex === 0 ? "Your first try" : "Retry " + v.runIndex
    const lines = [Math.round(v.redSeconds) + " s in the red", handText(v.handSeconds, v.handShadowSeconds), biggestText(v.biggest), APRON_LINE]
    this.body.text = lines.join("\n")
    this.lastBodyText = this.body.text
    this.lastRatioText = v.ratio === null ? "" : ratioText(v.ratio)
    this.ratio.text = this.lastRatioText
    this.ratio.textFill.color = v.ratio !== null && v.ratio > 1 ? AMBER_TEXT : WHITE
    this.card.showInFront(userWorld, userForward)
  }

  /** Bring the card back where it was (after Sources). */
  reopen(): void {
    this.card.root.enabled = true
  }

  hide(): void {
    this.card.hide()
  }
}
