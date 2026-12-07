/**
 * SourcesUI.ts — the sources card: disclaimer, the apron line (moved here from the
 * debrief in R2), three sources, what the floor lines mean and the CC BY 4.0 model
 * credits (R1). Opened from the debrief; Back returns to it.
 */
import { Card, CardButton, TEXT_DIM, TYPE } from "./CardUI"

export const APRON_LINE = "Apron cut ~95% of your body dose.\nYour eyes got all of it."

export const DISCLAIMER =
  "A teaching model of relative scatter, simplified from\npublished data. Not a dosimeter or medical device;\nit does not replace your badge or your\nradiation-protection officer."

const SOURCES =
  "1. UZ Leuven / FANC: Radiation protection in the cath lab\n2. Ray-cast scatter estimation, PMC5689942\n3. ICRP 118: eye-lens limit; BIR: radiation screens"

const LINES = "Floor lines: 2× and 4× the fluoro rate 1 m side-on.\nWhite edge: the shield's shadow."

/** CC BY 4.0 requires attribution (Sketchfab authors); doctor voice local Kokoro TTS, patient voice ElevenLabs. */
export const CREDITS =
  "3D models, CC BY 4.0 (Sketchfab): Box Games, Elite engineer,\nlaurentiubodisteanu, kareem.elgayyar, demagdev, Somar52,\nMikpultro, bachelorgkv. Voices: Kokoro, ElevenLabs."

export class SourcesUI {
  readonly card: Card
  private back: CardButton
  private onBack: () => void

  constructor(parent: SceneObject, material: Material, onBack: () => void) {
    this.onBack = onBack
    this.card = new Card(parent, "Sources", material, 34, 32)
    this.card.text("SourcesTitle", TYPE.headline, new vec3(0, 26, 1), "Sources")
    this.card.text("SourcesDisclaimer", TYPE.small, new vec3(0, 16.5, 1), DISCLAIMER)
    this.card.text("SourcesApron", TYPE.small, new vec3(0, 7.5, 1), APRON_LINE)
    this.card.text("SourcesList", TYPE.small, new vec3(0, 0, 1), SOURCES)
    this.card.text("SourcesLines", TYPE.small, new vec3(0, -7.5, 1), LINES)
    this.card.text("SourcesCredits", TYPE.label, new vec3(0, -15, 1), CREDITS, TEXT_DIM)
    this.back = this.card.bottomButton("BackButton", "Back")
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.back.bind(() => {
      if (this.card.visible) this.onBack()
    })
    this.card.hide()
  }
}
