/**
 * Tooltips.ts — R3a in-place tooltips, Learn runs only: small glass chips on the
 * X-ray tube, the detector and the shield's shadow. They name the parts, never
 * where to stand. They ride with the C-arm (parented to its pivot) and the
 * shield, and yaw to face the user. Wording lives here (text only in *UI-ish
 * modules; these are labels, no dose maths).
 */
import { Chip, panelMaterial } from "./CardUI"

const CLEAR: [number, number, number, number] = [0, 0, 0, 0]

/** C-arm pivot frame (cm): tube below the table, detector above the patient (Room.buildCArm). Nudged toward the nurse so they don't sit inside the parts. */
const TUBE_LOCAL = new vec3(0, -70, 28)
const DETECTOR_LOCAL = new vec3(0, 62, 28)
/** Shield frame (cm): low on the nurse's side (shield panel -Z faces the nurse), where the shadow falls. */
const SHADOW_LOCAL = new vec3(0, 18, -40)

export const TIP_TEXT = { tube: "X-ray tube: scatter starts here", detector: "Detector", shadow: "Shield shadow" }

export class Tooltips {
  private chips: Chip[] = []
  private visibleNow: boolean = false

  constructor(base: Material, cArmPivot: SceneObject, shieldPanel: SceneObject) {
    const m = panelMaterial(base)
    this.chips.push(this.make(m, cArmPivot, "TipTube", TUBE_LOCAL, TIP_TEXT.tube, 17))
    this.chips.push(this.make(m, cArmPivot, "TipDetector", DETECTOR_LOCAL, TIP_TEXT.detector, 6))
    this.chips.push(this.make(m, shieldPanel, "TipShadow", SHADOW_LOCAL, TIP_TEXT.shadow, 8))
    this.setVisible(false)
  }

  private make(m: Material, parent: SceneObject, name: string, local: vec3, text: string, halfW: number): Chip {
    const c = new Chip(parent, m, name, local, halfW, false, 2)
    c.set(text, CLEAR)
    // Scale so chips read at 1.5-3 m but stay small next to the gear.
    c.root.getTransform().setLocalScale(new vec3(0.7, 0.7, 0.7))
    return c
  }

  get visible(): boolean {
    return this.visibleNow
  }

  setVisible(on: boolean): void {
    this.visibleNow = on
    for (const c of this.chips) c.root.enabled = on
  }

  /** Yaw each chip toward the user (world position). Call every frame while visible. */
  update(userWorld: vec3): void {
    if (!this.visibleNow) return
    for (const c of this.chips) {
      const t = c.root.getTransform()
      const p = t.getWorldPosition()
      const yaw = Math.atan2(userWorld.x - p.x, userWorld.z - p.z)
      t.setWorldRotation(quat.angleAxis(yaw, vec3.up()))
    }
  }
}
