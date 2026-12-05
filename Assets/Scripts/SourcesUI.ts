/**
 * SourcesUI.ts — the sources card: disclaimer, three sources, what the floor
 * lines mean and the CC BY 4.0 model credits (R1). Opened from the debrief; Back returns to it.
 */
import { Card, CardButton } from "./CardUI"

export const DISCLAIMER =
  "A teaching model of relative scatter, simplified from\npublished data. Not a dosimeter or medical device;\nit does not replace your badge or your\nradiation-protection officer."

const SOURCES =
  "1. UZ Leuven / FANC: Radiation protection in the cath lab\n2. Ray-cast scatter estimation, PMC5689942\n3. ICRP 118: eye-lens limit; BIR: radiation screens"

const LINES = "Floor lines: 2× and 4× the fluoro rate 1 m side-on.\nWhite edge: the shield's shadow."

/** CC BY 4.0 requires attribution (Sketchfab authors); doctor voice is local Kokoro TTS. */
export const CREDITS =
  "3D models, CC BY 4.0 (Sketchfab): Box Games, Elite engineer, laurentiubodisteanu,\nkareem.elgayyar, demagdev, Somar52, Mikpultro. Doctor voice: Kokoro TTS."

export class SourcesUI {
  readonly card: Card
  private back: CardButton
  private onBack: () => void

  constructor(parent: SceneObject, material: Material, onBack: () => void) {
    this.onBack = onBack
    this.card = new Card(parent, "Sources", material, 36, 31)
    this.card.text("SourcesTitle", 40, new vec3(0, 24, 1), "Sources")
    this.card.text("SourcesDisclaimer", 24, new vec3(0, 12, 1), DISCLAIMER)
    this.card.text("SourcesList", 22, new vec3(0, -1.5, 1), SOURCES)
    this.card.text("SourcesLines", 22, new vec3(0, -10, 1), LINES)
    this.card.text("SourcesCredits", 16, new vec3(0, -17, 1), CREDITS)
    this.back = this.card.button("BackButton", "Back", new vec3(0, -24.5, 1), 12)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.back.bind(() => {
      if (this.card.visible) this.onBack()
    })
    this.card.hide()
  }
}
