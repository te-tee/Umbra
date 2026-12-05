/**
 * DebriefUI.ts — the debrief card (all its text lives here, Hard Rule 3) and
 * one big cyan Retry button. Placed once when shown: ~1 m in front of the
 * user, slightly below eye level, facing them. Light translucent card +
 * white text (additive display). M5 swaps this for a UIKit card + Sources.
 * Must not: compute dose or debrief maths (takes a ready DebriefView).
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { CostGroup } from "./Debrief"
import { ISO_Z } from "./Dose"
import { CYAN, ColorMesh, RGBA } from "./MeshKit"

const WHITE = new vec4(0.95, 0.97, 1.0, 1)
const AMBER = new vec4(1.0, 0.75, 0.3, 1)
const CARD: RGBA = [0.1, 0.12, 0.15, 1] // additive: faint light panel
const CARD_HALF_W = 32
const CARD_HALF_H = 27
const BUTTON_HALF_W = 14
const BUTTON_HALF_H = 5
/** World-space Text scale; measured: size 30 x scale 1 = ~0.3 cm/char -> 4.5 fits a 37-char line in the card. */
const TEXT_SCALE = 4.5
const DISTANCE = 100
/** Draw after the room (default 0): card < text < button < button label. */
const ORDER_CARD = 100
const MIN_DISTANCE = 50
/** Room footprint (world-root frame, cm): table, patient, operator, screens. The card never sits inside it. */
const BLOCK_X = 115
const BLOCK_Z_MIN = ISO_Z - 80
const BLOCK_Z_MAX = ISO_Z + 45

function blocked(local: vec3): boolean {
  return Math.abs(local.x) < BLOCK_X && local.z > BLOCK_Z_MIN && local.z < BLOCK_Z_MAX
}
const BELOW_EYE = 22

/** Everything the card shows, already computed by Debrief.ts. */
export interface DebriefView {
  runIndex: number // 0 = first try
  redSeconds: number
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
  return "Biggest cost:\n" + Math.round(b.seconds) + " s " + b.zone + " during " + b.mode + " = " + Math.round(b.share * 100) + "%"
}

export const APRON_LINE = "Apron cut ~95% of your body dose.\nYour eyes got all of it."

export class DebriefUI {
  readonly root: SceneObject
  readonly interactable: Interactable
  private title: Text
  private body: Text
  private ratio: Text
  private onRetry: () => void
  /** Last strings shown (for tests). */
  lastRatioText: string = ""
  lastBodyText: string = ""

  constructor(parent: SceneObject, material: Material, additive: Material, onRetry: () => void) {
    this.onRetry = onRetry
    // Own material copies with depth test off + high renderOrder: the card always draws
    // over the room, even when the user stands at the table. Field/trails keep the shared material.
    const cardMat = additive.clone()
    cardMat.mainPass.depthTest = false
    const buttonMat = material.clone()
    buttonMat.mainPass.depthTest = false
    this.root = global.scene.createSceneObject("Debrief")
    this.root.setParent(parent)

    const card = new ColorMesh()
    // Vertical quad in the root's XY plane, facing +z (toward the user).
    const i = card.addVertex(-CARD_HALF_W, -CARD_HALF_H, 0, 0, 0, 1, CARD)
    card.addVertex(CARD_HALF_W, -CARD_HALF_H, 0, 0, 0, 1, CARD)
    card.addVertex(CARD_HALF_W, CARD_HALF_H, 0, 0, 0, 1, CARD)
    card.addVertex(-CARD_HALF_W, CARD_HALF_H, 0, 0, 0, 1, CARD)
    card.addTri(i, i + 1, i + 2)
    card.addTri(i, i + 2, i + 3)
    this.order(card.build(this.root, "DebriefCard", cardMat), ORDER_CARD)

    this.title = this.makeText("DebriefTitle", 44, TEXT_SCALE, new vec3(0, 20, 1))
    this.body = this.makeText("DebriefBody", 30, TEXT_SCALE, new vec3(0, 0, 1))
    this.ratio = this.makeText("DebriefRatio", 40, TEXT_SCALE, new vec3(0, -19, 1))

    const button = new ColorMesh()
    button.addBox(0, 0, 0, BUTTON_HALF_W, BUTTON_HALF_H, 3, CYAN)
    const buttonObj = this.order(button.build(this.root, "RetryButton", buttonMat), ORDER_CARD + 2)
    buttonObj.getTransform().setLocalPosition(new vec3(0, -CARD_HALF_H - BUTTON_HALF_H - 4, 2))
    const retryLabel = this.makeText("RetryLabel", 40, TEXT_SCALE, new vec3(0, -CARD_HALF_H - BUTTON_HALF_H - 4, 4))
    retryLabel.text = "Retry"
    retryLabel.renderOrder = ORDER_CARD + 3

    const collider = buttonObj.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(BUTTON_HALF_W * 2 + 6, BUTTON_HALF_H * 2 + 6, 12)
    collider.shape = shape
    this.interactable = buttonObj.createComponent(Interactable.getTypeName()) as Interactable
    this.root.enabled = false
  }

  /** Subscribe from OnStartEvent (IK init-order rule). */
  bind(): void {
    this.interactable.onTriggerStart.add(() => {
      if (this.root.enabled) this.onRetry()
    })
  }

  get visible(): boolean {
    return this.root.enabled
  }

  /** userWorld/userForward from the camera; card stays where it was placed. */
  show(v: DebriefView, userWorld: vec3, userForward: vec3): void {
    this.title.text = v.runIndex === 0 ? "Your first try" : "Retry " + v.runIndex
    this.body.text = Math.round(v.redSeconds) + " s in the red\n" + biggestText(v.biggest) + "\n" + APRON_LINE
    this.lastBodyText = this.body.text
    this.lastRatioText = v.ratio === null ? "" : ratioText(v.ratio)
    this.ratio.text = this.lastRatioText
    this.ratio.textFill.color = v.ratio !== null && v.ratio > 1 ? AMBER : WHITE

    const flat = new vec3(userForward.x, 0, userForward.z)
    const dir = flat.length > 1e-3 ? flat.normalize() : new vec3(0, 0, -1)
    // ~1 m ahead, but step closer (down to 50 cm) so the card never hides inside the table.
    const toLocal = this.root.getParent().getTransform().getInvertedWorldTransform()
    const at = (d: number) => userWorld.add(dir.uniformScale(d)).add(new vec3(0, (-BELOW_EYE * d) / DISTANCE, 0))
    let dist = MIN_DISTANCE
    for (let d = DISTANCE; d >= MIN_DISTANCE; d -= 10) {
      if (!blocked(toLocal.multiplyPoint(at(d)))) {
        dist = d
        break
      }
    }
    const pos = at(dist)
    const t = this.root.getTransform()
    // Closer card -> smaller card: same angular size as at 1 m.
    const k = dist / DISTANCE
    t.setLocalScale(new vec3(k, k, k))
    t.setWorldPosition(pos)
    // Card front (+z) faces back toward the user.
    t.setWorldRotation(quat.angleAxis(Math.atan2(-dir.x, -dir.z), vec3.up()))
    this.root.enabled = true
  }

  hide(): void {
    this.root.enabled = false
  }

  private order(obj: SceneObject, renderOrder: number): SceneObject {
    const v = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    v.renderOrder = renderOrder
    return obj
  }

  private makeText(name: string, size: number, scale: number, pos: vec3): Text {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.root)
    o.getTransform().setLocalPosition(pos)
    o.getTransform().setLocalScale(new vec3(scale, scale, scale))
    const t = o.createComponent("Component.Text") as Text
    t.size = size
    t.textFill.color = WHITE
    t.depthTest = false
    t.renderOrder = ORDER_CARD + 1
    return t
  }
}
