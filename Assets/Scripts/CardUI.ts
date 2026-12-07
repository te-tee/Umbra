/**
 * CardUI.ts — "Umbra glass" UI system (devpost/ui-system.md): colour/type tokens and
 * the shared primitives every panel is built from: Card (floating panel), CardButton
 * (capsule, cyan = pressable), Chip, StepDots and RingStat. Panels are mid-tone glass
 * (never black: additive display), bright rim, off-white text; they blend normally
 * and draw on top (depth test off, renderOrder 100+).
 * Must not: know about case state or dose.
 */
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button"
import { ISO_Z } from "./Dose"
import { CYAN, ColorMesh, RGBA } from "./MeshKit"

// ---- Colour tokens (ui-system.md §3) ----
export const GLASS: RGBA = [0.26, 0.33, 0.42, 0.86]
export const GLASS_RAISED: RGBA = [0.34, 0.42, 0.52, 0.92]
export const RIM: RGBA = [0.78, 0.88, 0.96, 1]
export const RIM_SOFT: RGBA = [0.55, 0.64, 0.74, 1]
export const CLEAR: RGBA = [0, 0, 0, 0]
/** Old name kept for the caption chips. */
export const PANEL = GLASS
export const TEXT = new vec4(0.91, 0.95, 0.97, 1)
export const TEXT_DIM = new vec4(0.7, 0.77, 0.84, 1)
/** Old names: WHITE is the off-white text token. */
export const WHITE = TEXT
export const AMBER_TEXT = new vec4(1.0, 0.75, 0.3, 1)
/** Button fills: [resting, hovered]. The main action is filled brighter. */
const PRIMARY: RGBA[] = [[0.06, 0.46, 0.6, 1], [0.1, 0.62, 0.78, 1]]
const SECONDARY: RGBA[] = [GLASS_RAISED, [0.12, 0.42, 0.54, 1]]

// ---- Type tokens (size at TEXT_SCALE) ----
/**
 * The only text sizes in the Lens (Polish 3). hero = the "Umbra" title on the intro only;
 * headline = a card's heading; small = secondary lines; label = footers / captions (floor 18).
 */
export const TYPE = { hero: 52, title: 44, stat: 40, headline: 36, body: 28, chip: 24, small: 20, label: 18 }
export const TYPE_SIZES: number[] = Object.keys(TYPE).map((k) => (TYPE as { [k: string]: number })[k])
/** World-space Text scale; size 30 at this scale is ~1.35 cm per character. */
export const TEXT_SCALE = 4.5

// ---- Shape + render order ----
export const RADIUS = 5
export const RIM_W = 0.35
export const ORDER_CARD = 100
export const ORDER_CHIP = 104
export const ORDER_BUTTON = 102
export const ORDER_FACE = 110
export const ORDER_TEXT = 120
/** Capsule button half-height (8 cm targets pinch reliably) and the single-button half-width. */
export const BTN_HH = 4
export const BTN_HW = 12
/** Inset of a card's bottom buttons (and corner chip) from its edges. */
export const CARD_INSET = 3

/** Floating cards open this far ahead (play-test: 1 m felt too close and clipped the buttons). */
const DISTANCE = 140
const MIN_DISTANCE = 60
const BELOW_EYE = 16
/** Play-test 2026-12-07: full-size cards filled the view; every floating card shows at 85 %. */
export const CARD_SCALE = 0.85
/**
 * Room footprint (world-root frame, cm): the far half of the table, the operator and the screens.
 * A card never sits inside it. Cards draw on top (depth test off), so they may float over the
 * near half of the table, which lets them open at 1.4 m when you face it.
 */
const BLOCK_X = 115
const BLOCK_Z_MIN = ISO_Z - 80
const BLOCK_Z_MAX = ISO_Z

/** Appear: 180 ms scale 0.92 -> 1 (ui-system.md §3 Motion). */
const APPEAR_S = 0.18

/** World-space text child with the system's defaults. */
export function makeText(parent: SceneObject, name: string, size: number, pos: vec3, s: string = "", color: vec4 = TEXT, order: number = ORDER_TEXT): Text {
  const o = global.scene.createSceneObject(name)
  o.setParent(parent)
  o.getTransform().setLocalPosition(pos)
  o.getTransform().setLocalScale(new vec3(TEXT_SCALE, TEXT_SCALE, TEXT_SCALE))
  const t = o.createComponent("Component.Text") as Text
  t.size = size
  t.text = s
  t.textFill.color = color
  t.depthTest = false
  t.renderOrder = order
  return t
}

export function setOrder(obj: SceneObject, renderOrder: number): void {
  const v = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
  if (v) v.renderOrder = renderOrder
}

/** Glass slab: GLASS fill + bright RIM, centred at (cx, cy). */
export function glassSlab(parent: SceneObject, name: string, material: Material, cx: number, cy: number, halfW: number, halfH: number, order: number = ORDER_CARD): SceneObject {
  const m = new ColorMesh()
  const r = Math.min(RADIUS, halfH, halfW) // a radius past the half-height draws broken corners on thin strips
  m.addRoundedRect(cx, cy, 0, halfW, halfH, r, GLASS)
  m.addRoundedBorder(cx, cy, 0.1, halfW, halfH, r, RIM_W, RIM)
  const o = m.build(parent, name, material)
  setOrder(o, order)
  return o
}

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

/** Capsule face (fill + cyan rim) + label, drawn over a UIKit button that supplies the interaction. */
export function capsuleButton(parent: SceneObject, material: Material, name: string, label: string, pos: vec3, halfW: number, halfH: number = BTN_HH, primary: boolean = true, labelSize: number = TYPE.body): CardButton {
  const fills = primary ? PRIMARY : SECONDARY
  const face = new ColorMesh()
  face.addRoundedRect(pos.x, pos.y, pos.z + 1.4, halfW, halfH, halfH, fills[0])
  const faceVertices = face.vertexCount
  face.addRoundedBorder(pos.x, pos.y, pos.z + 1.5, halfW, halfH, halfH, RIM_W, CYAN)
  setOrder(face.build(parent, name + "Face", material), ORDER_FACE)
  makeText(parent, name + "Label", labelSize, pos.add(new vec3(0, 0, 2.5)), label)
  return new CardButton(parent, name, pos, halfW, halfH, face, faceVertices, fills)
}

/**
 * Status chip: capsule with an always-on soft outline and a fill that is either
 * clear (neutral / safe = empty) or a dose colour. Optional leading dot.
 */
export class Chip {
  readonly root: SceneObject
  private fill: ColorMesh
  private fillVertices: number
  private dot: ColorMesh | null = null
  private label: Text
  private lastFill: RGBA = [-1, -1, -1, -1]
  text: string = ""

  constructor(parent: SceneObject, material: Material, name: string, pos: vec3, halfW: number, withDot: boolean = false, halfH: number = 2.2) {
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    this.root.getTransform().setLocalPosition(pos)
    this.fill = new ColorMesh()
    this.fill.addRoundedRect(0, 0, 0.2, halfW, halfH, halfH, CLEAR)
    this.fillVertices = this.fill.vertexCount
    this.fill.addRoundedBorder(0, 0, 0.25, halfW, halfH, halfH, 0.25, RIM_SOFT)
    setOrder(this.fill.build(this.root, name + "Fill", material), ORDER_CHIP)
    if (withDot) {
      this.dot = new ColorMesh()
      this.dot.addRoundedRect(-halfW + halfH, 0, 0.3, 0.9, 0.9, 0.9, CLEAR)
      setOrder(this.dot.build(this.root, name + "Dot", material), ORDER_CHIP + 1)
    }
    this.label = makeText(this.root, name + "Label", TYPE.chip, new vec3(withDot ? 1 : 0, 0, 0.5))
  }

  /** fill = CLEAR for neutral/safe; dot = CLEAR to hide it. */
  set(s: string, fill: RGBA, dot: RGBA = CLEAR): void {
    if (s !== this.text) {
      this.text = s
      this.label.text = s
    }
    if (fill.some((v, i) => v !== this.lastFill[i])) {
      this.lastFill = fill
      for (let i = 0; i < this.fillVertices; i++) this.fill.setColor(i, fill)
      this.fill.commit()
    }
    if (this.dot) {
      this.dot.setColorAll(dot)
      this.dot.commit()
    }
  }
}

/** Phase stepper: N dots; done = soft filled, active = bright + rim, next = outline. */
export class StepDots {
  readonly root: SceneObject
  private fills: ColorMesh
  private ring: ColorMesh
  private perDot: number
  private ringPerDot: number
  private labels: Text[]
  private active: number = -1
  private names: string[]
  private allLabels: boolean

  constructor(parent: SceneObject, material: Material, name: string, pos: vec3, names: string[], spacing: number, allLabels: boolean) {
    this.names = names
    this.allLabels = allLabels
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    this.root.getTransform().setLocalPosition(pos)
    const x = (i: number) => (i - (names.length - 1) / 2) * spacing
    this.fills = new ColorMesh()
    this.ring = new ColorMesh()
    names.forEach((_, i) => this.fills.addRoundedRect(x(i), 0, 0.2, 1.1, 1.1, 1.1, CLEAR))
    this.perDot = this.fills.vertexCount / names.length
    names.forEach((_, i) => this.ring.addRoundedBorder(x(i), 0, 0.25, 1.1, 1.1, 1.1, 0.3, RIM_SOFT))
    this.ringPerDot = this.ring.vertexCount / names.length
    setOrder(this.fills.build(this.root, name + "Fill", material), ORDER_CHIP)
    setOrder(this.ring.build(this.root, name + "Ring", material), ORDER_CHIP + 1)
    this.labels = names.map((n, i) => makeText(this.root, name + "Label" + i, TYPE.label, new vec3(x(i), -2.8, 0.5), n, TEXT_DIM))
    this.setActive(0)
  }

  get activeIndex(): number {
    return this.active
  }

  setActive(index: number): void {
    if (index === this.active) return
    this.active = index
    for (let i = 0; i < this.names.length; i++) {
      const fill = i < index ? RIM_SOFT : i === index ? RIM : CLEAR
      const ring = i === index ? RIM : RIM_SOFT
      for (let k = 0; k < this.perDot; k++) this.fills.setColor(i * this.perDot + k, fill)
      for (let k = 0; k < this.ringPerDot; k++) this.ring.setColor(i * this.ringPerDot + k, ring)
      const l = this.labels[i]
      l.getSceneObject().enabled = this.allLabels || i === index
      l.textFill.color = i === index ? TEXT : TEXT_DIM
    }
    this.fills.commit()
    this.ring.commit()
  }
}

const RING_SEGMENTS = 48

/** Ring stat: soft track, an arc proportional to value (0..1), a centred number and a label under it. */
export class RingStat {
  readonly root: SceneObject
  private arc: ColorMesh
  private number: Text
  private label: Text
  private sub: Text
  numberText: string = ""

  constructor(parent: SceneObject, material: Material, name: string, pos: vec3, radius: number = 6, width: number = 0.9) {
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    this.root.getTransform().setLocalPosition(pos)
    const track = new ColorMesh()
    this.arc = new ColorMesh()
    for (const [m, z, c] of [[track, 0.2, RIM_SOFT], [this.arc, 0.3, CLEAR]] as [ColorMesh, number, RGBA][]) {
      for (let i = 0; i < RING_SEGMENTS; i++) {
        // Clockwise from 12 o'clock; one quad per segment so each can be coloured alone.
        const a0 = Math.PI / 2 - (i / RING_SEGMENTS) * Math.PI * 2
        const a1 = Math.PI / 2 - ((i + 1) / RING_SEGMENTS) * Math.PI * 2
        const w = m === track ? width * 0.45 : width
        const r0 = radius - w / 2, r1 = radius + w / 2
        const b = m.vertexCount
        m.addVertex(Math.cos(a0) * r0, Math.sin(a0) * r0, z, 0, 0, 1, c)
        m.addVertex(Math.cos(a0) * r1, Math.sin(a0) * r1, z, 0, 0, 1, c)
        m.addVertex(Math.cos(a1) * r1, Math.sin(a1) * r1, z, 0, 0, 1, c)
        m.addVertex(Math.cos(a1) * r0, Math.sin(a1) * r0, z, 0, 0, 1, c)
        m.addTri(b, b + 2, b + 1)
        m.addTri(b, b + 3, b + 2)
      }
    }
    setOrder(track.build(this.root, name + "Track", material), ORDER_CHIP)
    setOrder(this.arc.build(this.root, name + "Arc", material), ORDER_CHIP + 1)
    this.number = makeText(this.root, name + "Number", TYPE.stat, new vec3(0, 0, 0.5))
    this.label = makeText(this.root, name + "Label", TYPE.label, new vec3(0, -radius - 2.6, 0.5), "", TEXT_DIM)
    this.sub = makeText(this.root, name + "Sub", TYPE.label, new vec3(0, -radius - 5, 0.5), "", TEXT_DIM)
  }

  set(value: number, numberText: string, label: string, color: RGBA, sub: string = ""): void {
    const n = Math.round(Math.max(0, Math.min(1, value)) * RING_SEGMENTS)
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const c = i < n ? color : CLEAR
      for (let k = 0; k < 4; k++) this.arc.setColor(i * 4 + k, c)
    }
    this.arc.commit()
    this.numberText = numberText
    this.number.text = numberText
    this.label.text = label
    this.sub.text = sub
  }
}

export class Card {
  readonly root: SceneObject
  readonly halfW: number
  readonly halfH: number
  readonly material: Material
  private content: SceneObject
  private appearT: number = 1

  constructor(parent: SceneObject, name: string, base: Material, halfW: number, halfH: number) {
    this.material = panelMaterial(base)
    this.halfW = halfW
    this.halfH = halfH
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    this.content = global.scene.createSceneObject(name + "Content")
    this.content.setParent(this.root)
    glassSlab(this.content, name + "Panel", this.material, 0, 0, halfW, halfH)
  }

  text(name: string, size: number, pos: vec3, s: string = "", color: vec4 = TEXT): Text {
    return makeText(this.content, name, size, pos, s, color)
  }

  /** The y of a bottom-row button's centre: CARD_INSET above the card's bottom edge. */
  get bottomY(): number {
    return -this.halfH + CARD_INSET + BTN_HH
  }

  /** A single centred button on the card's bottom row (intro Start, sources Back, finish Start over). */
  bottomButton(name: string, label: string, halfW: number = BTN_HW, primary: boolean = true): CardButton {
    return this.button(name, label, new vec3(0, this.bottomY, 1), halfW, BTN_HH, primary)
  }

  button(name: string, label: string, pos: vec3, halfW: number, halfH: number = BTN_HH, primary: boolean = true, labelSize: number = TYPE.body): CardButton {
    return capsuleButton(this.content, this.material, name, label, pos, halfW, halfH, primary, labelSize)
  }

  get node(): SceneObject {
    return this.content
  }

  get visible(): boolean {
    return this.root.enabled
  }

  hide(): void {
    this.root.enabled = false
  }

  /** Enable and play the appear motion. */
  reveal(): void {
    this.root.enabled = true
    this.appearT = 0
  }

  /** Advance the appear motion; call every frame. */
  tick(dt: number): void {
    if (this.appearT >= 1) return
    this.appearT = Math.min(1, this.appearT + dt / APPEAR_S)
    const e = 1 - Math.pow(1 - this.appearT, 3)
    const s = 0.92 + 0.08 * e
    this.content.getTransform().setLocalScale(new vec3(s, s, s))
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
    const k = (CARD_SCALE * dist) / DISTANCE // closer card -> smaller card: same angular size
    t.setLocalScale(new vec3(k, k, k))
    t.setWorldPosition(at(dist))
    t.setWorldRotation(quat.angleAxis(Math.atan2(-dir.x, -dir.z), vec3.up())) // front (+z) faces the user
    this.reveal()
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
