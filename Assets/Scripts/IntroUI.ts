/**
 * IntroUI.ts — the start card: one-line story and a Start button (Umbra glass, R2).
 * Must not: start the case itself (main decides via onStart).
 */
import { Card, CardButton, TYPE } from "./CardUI"

const STORY = "Your first week in the cath lab.\nThe doctor has three shields.\nThe nurse holding the patient's\nhand has none."

export class IntroUI {
  readonly card: Card
  private start: CardButton
  private onStart: () => void

  constructor(parent: SceneObject, material: Material, onStart: () => void) {
    this.onStart = onStart
    this.card = new Card(parent, "Intro", material, 34, 24)
    this.card.text("IntroTitle", TYPE.title + 8, new vec3(0, 16, 1), "Umbra")
    this.card.text("IntroStory", TYPE.body, new vec3(0, 1, 1), STORY)
    this.start = this.card.button("StartButton", "Start", new vec3(0, -15.5, 1), 14)
  }

  /** Subscribe from OnStartEvent. */
  bind(): void {
    this.start.bind(() => {
      if (this.card.visible) this.onStart()
    })
  }
}
