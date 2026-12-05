/**
 * CardUI.ts — shared translucent blue-grey card: rounded panel, white text and
 * UIKit buttons with a filled cyan-rimmed face (cyan = interactable). The panel blends over
 * the virtual room (not additively) so bright models behind never wash out the
 * text, and everything draws on top (depth test off, renderOrder 100+).
 * Must not: know about case state or dose.
 */
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button"
import { ISO_Z } from "./Dose"
import { CYAN, ColorMesh, RGBA } from "./MeshKit"

export const WHITE = new vec4(0.95, 0.97, 1.0, 1)
export const AMBER_TEXT = new vec4(1.0, 0.75, 0.3, 1)
export const PANEL: RGBA = [0.17, 0.23, 0.32, 0.93]
const EDGE: RGBA = [0.35, 0.42, 0.5, 1]
/** Button fills: [resting, hovered]. The main action is filled brighter. */
const PRIMARY: RGBA[] = [[0.06, 0.46, 0.6, 1], [0.1, 0.62, 0.78, 1]]
const SECONDARY: RGBA[] = [[0.13, 0.26, 0.36, 1], [0.12, 0.42, 0.54, 1]]
/** World-space Text scale; size 30 at this scale is ~1.35 cm per character. */
export const TEXT_SCALE = 4.5
/** Draw after the room (default 0): card < button < face < text. */
const ORDER_CARD = 100
const ORDER_BUTTON = 102
const ORDER_FACE = 110
const ORDER_TEXT = 120

const DISTANCE = 100
const MIN_DISTANCE = 50
const BELOW_EYE = 16
/** Room footprint (world-root frame, cm): table, patient, operator, screens. A card never sits inside it. */
const BLOCK_X = 115
const BLOCK_Z_MIN = ISO_Z - 80
const BLOCK_Z_MAX = ISO_Z + 45

export class CardButton {
  readonly object: SceneObject
  button: Button | null = null
  private halfW: number
  private halfH: number
  private face: ColorMesh
  private fills: RGBA[]
  private faceVertices: number

  constructor(card: SceneObject, name: string, pos: vec3, halfW: number, halfH: number, face: ColorMesh, faceVertices: number, fills: RGBA[]) {
    this.face = face
    this.faceVertices = faceVertices
    this.fills = fills
    this.object = global.scene.createSceneObject(name)
    this.object.setParent(card)
    this.object.getTransform().setLocalPosition(pos)
    this.halfW = halfW
    this.halfH = halfH
  }

  /** Create the UIKit button and subscribe. Call from OnStartEvent while the card is enabled. */
  bind(onPress: () => void): void {
    const b = this.object.createComponent(Button.getTypeName()) as Button
    b.setVariant({ theme: "System3", shape: "Capsule", style: "Secondary" })
    b.size = new vec3(this.halfW * 2, this.halfH * 2, 2)
    b.initialize()
    b.depthTest = false
    b.renderOrder = ORDER_BUTTON
    b.onHoverEnter.add(() => this.highlight(true))
    b.onHoverExit.add(() => this.highlight(false))
    b.onTriggerUp.add(() => {
      this.highlight(false) // the card may hide before a hover-exit arrives
      onPress()
    })
    this.button = b
  }

  private highlight(on: boolean): void {
    const c = this.fills[on ? 1 : 0]
    for (let i = 0; i < this.faceVertices; i++) this.face.setColor(i, c)
    this.face.commit()
  }
}

export class Card {
  readonly root: SceneObject
  readonly halfH: number
  private material: Material

  constructor(parent: SceneObject, name: string, base: Material, halfW: number, halfH: number) {
    this.material = panelMaterial(base)
    this.halfH = halfH
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    const m = new ColorMesh()
    m.addRoundedRect(0, 0, 0, halfW, halfH, 5, PANEL)
    m.addRoundedBorder(0, 0, 0.1, halfW, halfH, 5, 0.4, EDGE)
    this.order(m.build(this.root, name + "Panel", this.material), ORDER_CARD)
  }

  text(name: string, size: number, pos: vec3, s: string = ""): Text {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.root)
    o.getTransform().setLocalPosition(pos)
    o.getTransform().setLocalScale(new vec3(TEXT_SCALE, TEXT_SCALE, TEXT_SCALE))
    const t = o.createComponent("Component.Text") as Text
    t.size = size
    t.text = s
    t.textFill.color = WHITE
    t.depthTest = false
    t.renderOrder = ORDER_TEXT
    return t
  }

  /**
   * One capsule face (fill + thin cyan rim) drawn over the UIKit button, which
   * supplies the interaction.
   */
  button(name: string, label: string, pos: vec3, halfW: number, halfH: number = 4, primary: boolean = true): CardButton {
    const fills = primary ? PRIMARY : SECONDARY
    const face = new ColorMesh()
    face.addRoundedRect(pos.x, pos.y, pos.z + 1.4, halfW, halfH, halfH, fills[0])
    const faceVertices = face.vertexCount
    face.addRoundedBorder(pos.x, pos.y, pos.z + 1.5, halfW, halfH, halfH, 0.35, CYAN)
    this.order(face.build(this.root, name + "Face", this.material), ORDER_FACE)
    this.text(name + "Label", 32, pos.add(new vec3(0, 0, 2.5)), label)
    return new CardButton(this.root, name, pos, halfW, halfH, face, faceVertices, fills)
  }

  get visible(): boolean {
    return this.root.enabled
  }

  hide(): void {
    this.root.enabled = false
  }

  /**
   * Show ~1 m ahead of the user, slightly below eye level, facing them. Steps
   * closer (down to 50 cm) and shrinks to match when the room is in the way.
   */
  showInFront(userWorld: vec3, userForward: vec3): void {
    const flat = new vec3(userForward.x, 0, userForward.z)
    const dir = flat.length > 1e-3 ? flat.normalize() : new vec3(0, 0, -1)
    const toLocal = this.root.getParent().getTransform().getInvertedWorldTransform()
    const at = (d: number) => userWorld.add(dir.uniformScale(d)).add(new vec3(0, (-BELOW_EYE * d) / DISTANCE, 0))
    let dist = MIN_DISTANCE
    for (let d = DISTANCE; d >= MIN_DISTANCE; d -= 10) {
      if (!blocked(toLocal.multiplyPoint(at(d)))) {
        dist = d
        break
      }
    }
    const t = this.root.getTransform()
    const k = dist / DISTANCE // closer card -> smaller card: same angular size
    t.setLocalScale(new vec3(k, k, k))
    t.setWorldPosition(at(dist))
    t.setWorldRotation(quat.angleAxis(Math.atan2(-dir.x, -dir.z), vec3.up())) // front (+z) faces the user
    this.root.enabled = true
  }

  private order(obj: SceneObject, renderOrder: number): void {
    const v = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    v.renderOrder = renderOrder
  }
}

/** Alpha-blended, drawn on top: the backing for cards and the fixed label. */
export function panelMaterial(base: Material): Material {
  const m = base.clone()
  m.mainPass.blendMode = BlendMode.Normal
  m.mainPass.depthTest = false
  m.mainPass.depthWrite = false
  return m
}

function blocked(local: vec3): boolean {
  return Math.abs(local.x) < BLOCK_X && local.z > BLOCK_Z_MIN && local.z < BLOCK_Z_MAX
}
