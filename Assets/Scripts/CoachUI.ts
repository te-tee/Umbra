/**
 * CoachUI.ts — the training coach panel: a small glass card that lazily follows
 * the nurse, low-left in view (never over the table), with case-step dots, a
 * short title and one instruction. Turns magenta and pulses for the exposure
 * warning. Hidden when the coach has nothing to say or a big card is open.
 * Wording for every CoachId lives here (text only in *UI.ts).
 */
import { CoachAdvice, CoachId } from "./Coach"
import { PANEL, WHITE, panelMaterial } from "./CardUI"
import { ColorMesh, RGBA } from "./MeshKit"

const HALF_W = 17
const HALF_H = 7.5
/** Camera-frame offset (cm): left of centre, below eye level, ~75 cm out (FOV is only ~27 cm half-wide there). */
const OFFSET = new vec3(-11, -12, -75)
/** Whole panel scale: ~19 x 8 cm in the world, small enough to leave the table in view. */
const PANEL_SCALE = 0.55
const FOLLOW = 0.12
const TEXT_SCALE = 4.5
const WARN_FILL: RGBA = [0.62, 0.1, 0.4, 0.95]
const DOT_OFF: RGBA = [0.42, 0.48, 0.56, 1]
const DOT_ON: RGBA = [0.2, 0.9, 1.0, 1]
const PINK = new vec4(1.0, 0.85, 0.93, 1)
const GOOD = new vec4(0.6, 1.0, 0.85, 1)
export const STEP_NAMES = ["Time-out", "Fluoro", "LAO cine", "RAO cine", "Debrief"]
const ORDER = 90

/** Title + body for each advice (body lines kept short for the narrow panel). */
export function coachWords(a: CoachAdvice): { title: string; body: string } {
  const plural = a.steps === 1 ? "" : "s"
  const words: Record<CoachId, { title: string; body: string }> = {
    none: { title: "", body: "" },
    warnStepBack: { title: "Direct scatter!", body: `Step back ${a.steps} step${plural},\nor get behind the shield.` },
    warnShield: { title: "Direct scatter!", body: "Pull the shield between\nyou and the patient." },
    beforeBeam: { title: "Beam coming", body: "Scatter comes off the patient.\nStand back or behind the shield." },
    cineCountdown: { title: "Cine on your side", body: "The tube swung to your side.\nShield up before it fires." },
    armSwinging: { title: "C-arm moving", body: "The hot side follows the tube.\nCheck where you stand." },
    handAsk: { title: "The patient needs you", body: "Shield between you and the\ntube first, then take the hand." },
    handFromShadow: { title: "Hot side is yours", body: "Reach the hand only\nfrom behind the shield." },
    keepBack: { title: "Keep your distance", body: "The tube is on your side.\nStay back or behind the shield." },
    goodHandShadow: { title: "Good", body: "Holding their hand\nfrom the shadow." },
    goodShadow: { title: "Good", body: "You're in the\nshield's shadow." },
    lowHere: { title: "Low scatter here", body: "Stay within reach\nof the patient's hand." },
  }
  return words[a.id]
}

export class CoachUI {
  readonly root: SceneObject
  private warnBacking: SceneObject
  private marker: SceneObject
  private title: Text
  private body: Text
  private pos: vec3 | null = null
  private pulse: number = 0
  /** Last advice shown (for tests). */
  shown: CoachAdvice | null = null

  constructor(parent: SceneObject, base: Material) {
    const mat = panelMaterial(base)
    this.root = global.scene.createSceneObject("CoachPanel")
    this.root.setParent(parent)
    this.root.getTransform().setLocalScale(new vec3(PANEL_SCALE, PANEL_SCALE, PANEL_SCALE))
    const panel = new ColorMesh()
    panel.addRoundedRect(0, 0, 0, HALF_W, HALF_H, 3, PANEL)
    order(panel.build(this.root, "CoachBacking", mat), ORDER)
    const warn = new ColorMesh()
    warn.addRoundedRect(0, 0, 0.05, HALF_W, HALF_H, 3, WARN_FILL)
    this.warnBacking = warn.build(this.root, "CoachWarnBacking", mat)
    order(this.warnBacking, ORDER + 1)

    // Step dots along the top; a bright dot marks the current step.
    const dots = new ColorMesh()
    STEP_NAMES.forEach((_, i) => dots.addRoundedRect(dotX(i), HALF_H - 2.2, 0.1, 0.7, 0.7, 0.7, DOT_OFF))
    order(dots.build(this.root, "CoachDots", mat), ORDER + 2)
    const mk = new ColorMesh()
    mk.addRoundedRect(0, 0, 0, 1.6, 0.8, 0.8, DOT_ON)
    this.marker = mk.build(this.root, "CoachDotNow", mat)
    order(this.marker, ORDER + 3)

    this.title = this.text("CoachTitle", 26, new vec3(0, 1.4, 0.3))
    this.body = this.text("CoachBody", 18, new vec3(0, -3.6, 0.3))
    this.root.enabled = false
  }

  private text(name: string, size: number, pos: vec3): Text {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.root)
    o.getTransform().setLocalPosition(pos)
    o.getTransform().setLocalScale(new vec3(TEXT_SCALE, TEXT_SCALE, TEXT_SCALE))
    const t = o.createComponent("Component.Text") as Text
    t.size = size
    t.textFill.color = WHITE
    t.depthTest = false
    t.renderOrder = ORDER + 5
    return t
  }

  get visible(): boolean {
    return this.root.enabled
  }

  get titleText(): string {
    return this.root.enabled ? this.title.text : ""
  }

  /**
   * Show the advice (or hide on "none"/blocked) and follow the head lazily.
   * step: 0..4 index into STEP_NAMES.
   */
  update(a: CoachAdvice, step: number, blocked: boolean, cameraWorld: vec3, cameraRotation: quat, dt: number): void {
    this.shown = a
    const show = a.id !== "none" && !blocked
    if (!show) {
      this.root.enabled = false
      this.pos = null
      return
    }
    this.root.enabled = true
    const w = coachWords(a)
    if (this.title.text !== w.title) this.title.text = w.title
    if (this.body.text !== w.body) this.body.text = w.body
    const good = a.id === "goodShadow" || a.id === "goodHandShadow"
    this.title.textFill.color = a.warn ? PINK : good ? GOOD : WHITE
    this.pulse = a.warn ? this.pulse + dt : 0
    this.warnBacking.enabled = a.warn && Math.floor(this.pulse * 3) % 2 === 0
    this.marker.getTransform().setLocalPosition(new vec3(dotX(Math.max(0, Math.min(4, step))), HALF_H - 2.2, 0.2))

    const target = cameraWorld.add(cameraRotation.multiplyVec3(OFFSET))
    this.pos = this.pos ? vec3.lerp(this.pos, target, FOLLOW) : target
    const t = this.root.getTransform()
    t.setWorldPosition(this.pos)
    t.setWorldRotation(cameraRotation)
  }
}

function dotX(i: number): number {
  return -HALF_W + 4 + i * 3.4
}

function order(o: SceneObject, n: number): void {
  const v = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
  if (v) v.renderOrder = n
}
