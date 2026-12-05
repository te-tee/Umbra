/**
 * GearRack.ts — R3a gown-up step: a rack to the nurse's left with the lead apron,
 * thyroid collar, lead glasses and dosimeter badge. In Prep each item is a tap
 * target (cyan outline = interactable); tapping puts it on (it leaves the rack).
 * A small "Gown up" sign lists what is still on the rack and has a Ready button.
 * Skipping items is allowed: that is the teachable mistake, reported in the debrief.
 * Must not: start the case itself (main decides via onReady).
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { CardButton, RIM_W, TEXT_DIM, TYPE, capsuleButton, glassSlab, makeText, panelMaterial, setOrder } from "./CardUI"
import { CYAN, ColorMesh, RGBA } from "./MeshKit"

export type GearId = "apron" | "collar" | "glasses" | "badge"
export const GEAR_IDS: GearId[] = ["apron", "collar", "glasses", "badge"]
export type Gear = Record<GearId, boolean>
export const NO_GEAR: Gear = { apron: false, collar: false, glasses: false, badge: false }
export const GEAR_NAMES: Record<GearId, string> = { apron: "Apron", collar: "Thyroid collar", glasses: "Lead glasses", badge: "Badge" }

/** Rack position (world-root frame, cm): left of the start spot, clear of the hand circle and the table. */
export const RACK_X = -95
export const RACK_Z = -30

// Mid-tone colours: dark props vanish on an additive display.
const LEAD: RGBA = [0.32, 0.45, 0.66, 1]
const FRAME: RGBA = [0.55, 0.58, 0.62, 1]
const LENS: RGBA = [0.62, 0.7, 0.78, 1]
const BADGE: RGBA = [0.86, 0.85, 0.78, 1]

interface Item {
  id: GearId
  root: SceneObject
  interactable: Interactable
}

export class GearRack {
  readonly root: SceneObject
  private items: Item[] = []
  private sign: SceneObject
  private list: Text
  private ready: CardButton
  private active: boolean = false
  private onTake: (id: GearId) => void
  private onReady: () => void
  readonly worn: Gear = { ...NO_GEAR }

  constructor(parent: SceneObject, base: Material, floorY: number, onTake: (id: GearId) => void, onReady: () => void) {
    this.onTake = onTake
    this.onReady = onReady
    const panel = panelMaterial(base)
    this.root = global.scene.createSceneObject("GearRack")
    this.root.setParent(parent)
    const t = this.root.getTransform()
    t.setLocalPosition(new vec3(RACK_X, floorY, RACK_Z))
    t.setLocalRotation(quat.angleAxis(Math.atan2(-RACK_X, -RACK_Z), vec3.up())) // front (+z) faces the start spot

    const stand = new ColorMesh()
    stand.addEllipsoid(0, 3, -4, 24, 3, 16, FRAME) // base
    stand.addLimb(new vec3(0, 0, -6), new vec3(0, 176, -6), 2, 2, FRAME) // post
    stand.addLimb(new vec3(-32, 166, -6), new vec3(32, 166, -6), 1.5, 1.5, FRAME) // hook bar
    stand.addBox(16, 112, 2, 17, 1, 8, FRAME) // shelf for glasses + badge
    stand.build(this.root, "GearStand", base)

    this.addItem("apron", base, panel, new vec3(-15, 132, 0), new vec3(32, 62, 10), 17, 32, (m) => {
      m.addBox(0, 0, 0, 14, 28, 1.5, LEAD) // apron front
      m.addLimb(new vec3(-6, 27, 0), new vec3(-3, 34, -5), 2, 2, LEAD) // shoulder straps up to the hook
      m.addLimb(new vec3(6, 27, 0), new vec3(3, 34, -5), 2, 2, LEAD)
    })
    this.addItem("collar", base, panel, new vec3(18, 151, 0), new vec3(22, 20, 10), 11, 10, (m) => {
      m.addLimb(new vec3(-7, 4, 0), new vec3(-6, -4, 0), 2.6, 2.6, LEAD)
      m.addLimb(new vec3(-6, -4, 0), new vec3(6, -4, 0), 2.6, 2.6, LEAD)
      m.addLimb(new vec3(6, -4, 0), new vec3(7, 4, 0), 2.6, 2.6, LEAD)
      m.addLimb(new vec3(0, 6, -4), new vec3(0, 14, -5), 0.8, 0.8, FRAME) // hanging loop
    })
    this.addItem("glasses", base, panel, new vec3(9, 116, 5), new vec3(18, 10, 14), 9, 5, (m) => {
      m.addEllipsoid(-3.4, 0, 0, 2.9, 2.1, 0.7, LENS)
      m.addEllipsoid(3.4, 0, 0, 2.9, 2.1, 0.7, LENS)
      m.addLimb(new vec3(-0.8, 0.6, 0), new vec3(0.8, 0.6, 0), 0.4, 0.4, FRAME) // bridge
      m.addLimb(new vec3(-6.2, 0.6, 0), new vec3(-6.4, 0.2, -7), 0.35, 0.35, FRAME) // temples
      m.addLimb(new vec3(6.2, 0.6, 0), new vec3(6.4, 0.2, -7), 0.35, 0.35, FRAME)
    })
    this.addItem("badge", base, panel, new vec3(24, 116, 5), new vec3(10, 12, 10), 5, 6, (m) => {
      m.addBox(0, 0, 0, 2.5, 3.5, 0.4, BADGE)
      m.addLimb(new vec3(0, 3.5, -0.4), new vec3(0, 5, -0.6), 0.5, 0.5, FRAME) // clip
    })

    // Sign to the right of the rack: what's left, and Ready.
    this.sign = global.scene.createSceneObject("GownUpSign")
    this.sign.setParent(this.root)
    this.sign.getTransform().setLocalPosition(new vec3(52, 140, 0))
    glassSlab(this.sign, "GownUpPanel", panel, 0, 0, 16, 14)
    makeText(this.sign, "GownUpTitle", TYPE.chip, new vec3(0, 10.5, 0.5), "Gown up")
    this.list = makeText(this.sign, "GownUpList", TYPE.label, new vec3(0, 3, 0.5), "", TEXT_DIM)
    this.ready = capsuleButton(this.sign, panel, "GownReadyButton", "Ready", new vec3(0, -9, 0.5), 9, 3.5)
    this.refreshList()
  }

  private addItem(id: GearId, base: Material, panel: Material, pos: vec3, collider: vec3, rimHalfW: number, rimHalfH: number, build: (m: ColorMesh) => void): void {
    const root = global.scene.createSceneObject("Gear" + id.charAt(0).toUpperCase() + id.slice(1))
    root.setParent(this.root)
    root.getTransform().setLocalPosition(pos)
    const m = new ColorMesh()
    build(m)
    m.build(root, root.name + "Mesh", base)
    const rim = new ColorMesh()
    rim.addRoundedBorder(0, 0, -3, rimHalfW, rimHalfH, Math.min(4, rimHalfH), RIM_W, CYAN) // cyan = tap me
    setOrder(rim.build(root, root.name + "Rim", panel), 104)
    const c = root.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = collider
    c.shape = shape
    const interactable = root.createComponent(Interactable.getTypeName()) as Interactable
    this.items.push({ id, root, interactable })
  }

  /** Subscribe from OnStartEvent (IK init-order rule), then lock until Prep. */
  bind(): void {
    for (const it of this.items) {
      // On release, not on press: hiding the item mid-pinch leaves the interactor waiting for an end event.
      it.interactable.onTriggerEnd.add(() => this.take(it.id))
    }
    this.ready.bind(() => {
      if (this.active) this.onReady()
    })
    this.setActive(false)
  }

  /** Prep: items can be taken and the sign shows. showList = false (Assess) hides what is still on the rack. */
  setActive(on: boolean, showList: boolean = true): void {
    this.active = on
    this.sign.enabled = on
    this.list.getSceneObject().enabled = showList
  }

  get isActive(): boolean {
    return this.active
  }

  /** The sign's "still on the rack" list is showing (Learn Prep only). */
  get listVisible(): boolean {
    return this.active && this.list.getSceneObject().enabled
  }

  /** Put an item on (no-op outside Prep or if already worn). Tests call this directly. */
  take(id: GearId): void {
    if (!this.active || this.worn[id]) return
    this.worn[id] = true
    const it = this.items.find((i) => i.id === id)
    if (it) it.root.enabled = false
    this.refreshList()
    this.onTake(id)
  }

  /** Everything back on the rack (LEAF hygiene). */
  reset(): void {
    for (const it of this.items) {
      this.worn[it.id] = false
      it.root.enabled = true
    }
    this.refreshList()
  }

  private refreshList(): void {
    const left = GEAR_IDS.filter((id) => !this.worn[id]).map((id) => GEAR_NAMES[id])
    this.list.text = left.length === 0 ? "All on. Press Ready." : left.join("\n")
  }
}
