/**
 * SourcesUI.ts — the sources card: disclaimer, three sources and what the
 * floor lines mean. Opened from the debrief; Back returns to it.
 */
import { Card, CardButton } from "./CardUI"

export const DISCLAIMER =
  "A teaching model of relative scatter, simplified from\npublished data. Not a dosimeter or medical device;\nit does not replace your badge or your\nradiation-protection officer."

const SOURCES =
  "1. UZ Leuven / FANC: Radiation protection in the cath lab\n2. Ray-cast scatter estimation, PMC5689942\n3. ICRP 118: eye-lens limit; BIR: radiation screens"

const LINES = "Floor lines: 2× and 4× the fluoro rate 1 m side-on.\nWhite edge: the shield's shadow."

export class SourcesUI {
  readonly card: Card
  private back: CardButton
  private onBack: () => void

  constructor(parent: SceneObject, material: Material, onBack: () => void) {
    this.onBack = onBack
    this.card = new Card(parent, "Sources", material, 36, 28)
    this.card.text("SourcesTitle", 40, new vec3(0, 21, 1), "Sources")
    this.card.text("SourcesDisclaimer", 24, new vec3(0, 9, 1), DISCLAIMER)
    this.card.text("SourcesList", 22, new vec3(0, -4.5, 1), SOURCES)
    this.card.text("SourcesLines", 22, new vec3(0, -13, 1), LINES)
    this.back = this.card.button("BackButton", "Back", new vec3(0, -21, 1), 12)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.back.bind(() => {
      if (this.card.visible) this.onBack()
    })
    this.card.hide()
  }
}
