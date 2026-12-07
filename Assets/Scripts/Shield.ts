/**
 * Shield.ts — rolling lead shield (80 x 180 cm). Pinch-grab and drag; it only
 * slides on the floor and auto-turns to face the scatter source, so the user
 * decides WHERE it goes, never its angle. Publishes its floor footprint as a
 * ShieldSegment for dose() (rule 3).
 * Like a real mobile barrier it has a lead lower panel and a clear lead-glass
 * window. Grabbable: lead panel, top rail, both cyan side posts (cyan = interactable),
 * and the window too, except while the patient's hand is waiting to be taken
 * (then a pinch through the window must reach the hand; main calls setWindowGrabbable).
 * Must not: compute dose.
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import { ISO_X, ISO_Z } from "./Dose"
import type { ShieldSegment } from "./Dose"
import { ColorMesh, RGBA } from "./MeshKit"

const HALF_W = 40
const HEIGHT = 180
const LEAD: RGBA = [0.36, 0.55, 0.68, 1]
const WINDOW: RGBA = [0.04, 0.15, 0.15, 1] // additive: blue-green lead glass, still see-through
const GLINT: RGBA = [0.16, 0.3, 0.32, 1]
/** Lead panel height; the window above it must stay clear of the line of sight to the hand. */
export const LEAD_TOP = 98
const FRAME: RGBA = [0.2, 0.9, 1.0, 1] // cyan frame = interactable
/** Handle (drag origin) sits on the lead panel, this far above the floor. */
const HANDLE_Y = 60
const GRAB_DEPTH = 14

export class Shield {
  readonly sceneObject: SceneObject
  readonly interactable: Interactable
  readonly manipulation: InteractableManipulation
  /** Yawing panel; its local +Z faces the source, -Z faces the nurse. */
  readonly panel: SceneObject
  private floorY: number
  readonly segment: ShieldSegment = { ax: 0, az: 0, bx: 0, bz: 0 }
  private windowGrab: SceneObject

  constructor(parent: SceneObject, material: Material, additive: Material, floorY: number, x: number, z: number) {
    this.floorY = floorY
    // Unrotated handle carries IK; the panel child (visuals + colliders) does the yaw.
    const root = global.scene.createSceneObject("Shield")
    root.setParent(parent)
    root.getTransform().setLocalPosition(new vec3(x, floorY + HANDLE_Y, z))
    this.sceneObject = root

    this.panel = global.scene.createSceneObject("ShieldPanel")
    this.panel.setParent(root)
    this.panel.getTransform().setLocalPosition(new vec3(0, -HANDLE_Y, 0))
    const m = new ColorMesh()
    m.addBox(0, (15 + LEAD_TOP) / 2, 0, HALF_W - 1.5, (LEAD_TOP - 15) / 2, 1.5, LEAD)
    m.addBox(0, LEAD_TOP, 0, HALF_W, 1.5, 2.2, FRAME) // window sill
    m.addBox(0, HEIGHT + 13, 0, HALF_W, 2, 2.2, FRAME) // top rail
    m.addBox(-HALF_W, HEIGHT / 2 + 15, 0, 1.5, HEIGHT / 2, 2.2, FRAME)
    m.addBox(HALF_W, HEIGHT / 2 + 15, 0, 1.5, HEIGHT / 2, 2.2, FRAME)
    m.addBox(0, 8, 0, HALF_W + 5, 7, 18, [0.4, 0.42, 0.45, 1]) // wheeled base
    m.build(this.panel, "ShieldMesh", material)

    const glass = new ColorMesh()
    glass.addBox(0, (LEAD_TOP + HEIGHT + 13) / 2, 0, HALF_W - 1.5, (HEIGHT + 13 - LEAD_TOP) / 2, 0.3, WINDOW)
    // Diagonal glints: the usual cue that a pane is glass.
    addStripe(glass, -24, 128, 20, 40, 5)
    addStripe(glass, -12, 126, 20, 40, 2)
    addStripe(glass, 6, 148, 16, 32, 3.5)
    glass.build(this.panel, "ShieldWindow", additive)

    this.addGrabBox("ShieldLeadGrab", 0, LEAD_TOP / 2, HALF_W * 2 + 8, LEAD_TOP)
    this.addGrabBox("ShieldRailGrab", 0, HEIGHT + 13, HALF_W * 2 + 8, 12)
    for (const s of [-1, 1]) this.addGrabBox(s < 0 ? "ShieldPostGrabL" : "ShieldPostGrabR", s * HALF_W, HEIGHT / 2 + 15, 10, HEIGHT)
    this.windowGrab = this.addGrabBox("ShieldWindowGrab", 0, (LEAD_TOP + HEIGHT + 13) / 2, HALF_W * 2 - 8, HEIGHT + 13 - LEAD_TOP - 12)

    this.interactable = root.createComponent(Interactable.getTypeName()) as Interactable
    this.manipulation = root.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation
    this.manipulation.setCanRotate(false)
    this.manipulation.setCanScale(false)
    this.manipulation.enableYTranslation = false
    // 1:1 floor drag: no distance-based depth stretch, no smoothing lag (predictable placement).
    this.manipulation.enableStretchZ = false
    this.manipulation.useFilter = false
    this.update()
  }

  /** Thin box collider on the panel; the Interactable on the root picks up child colliders. */
  private addGrabBox(name: string, centreX: number, centreY: number, width: number, height: number): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.panel)
    o.getTransform().setLocalPosition(new vec3(centreX, centreY, 0))
    const collider = o.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(width, height, GRAB_DEPTH)
    collider.shape = shape
    return o
  }

  /** Window grabbable unless the patient's hand must be pinched through it. */
  setWindowGrabbable(on: boolean): void {
    if (this.windowGrab.enabled !== on) this.windowGrab.enabled = on
  }

  get windowGrabbable(): boolean {
    return this.windowGrab.enabled
  }

  /** Keep it on the floor, face the source, refresh the footprint. Call every frame. */
  update(): void {
    const t = this.sceneObject.getTransform()
    const p = t.getLocalPosition()
    const y = this.floorY + HANDLE_Y
    if (Math.abs(p.y - y) > 0.01) t.setLocalPosition(new vec3(p.x, y, p.z))
    const dx = ISO_X - p.x
    const dz = ISO_Z - p.z
    const yaw = Math.atan2(dx, dz) // local +Z (panel normal) points at the source
    this.panel.getTransform().setLocalRotation(quat.angleAxis(yaw, vec3.up()))
    const rx = Math.cos(yaw), rz = -Math.sin(yaw) // panel's local +X in floor coords
    this.segment.ax = p.x - rx * HALF_W
    this.segment.az = p.z - rz * HALF_W
    this.segment.bx = p.x + rx * HALF_W
    this.segment.bz = p.z + rz * HALF_W
  }

  /** R4 replay: put the shield at a recorded floor position (update() then re-aims it and the footprint). */
  moveTo(x: number, z: number): void {
    const t = this.sceneObject.getTransform()
    t.setLocalPosition(new vec3(x, t.getLocalPosition().y, z))
  }

  /** Floor position (world-root frame). */
  get position(): vec3 {
    return this.sceneObject.getTransform().getLocalPosition()
  }
}

/** Slanted band from (x, y) rising by (dx, dy), `width` cm wide, visible from both sides. */
function addStripe(m: ColorMesh, x: number, y: number, dx: number, dy: number, width: number): void {
  const i = m.vertexCount
  for (const p of [[x, y], [x + width, y], [x + dx + width, y + dy], [x + dx, y + dy]]) m.addVertex(p[0], p[1], -0.5, 0, 0, -1, GLINT)
  m.addTri(i, i + 1, i + 2)
  m.addTri(i, i + 2, i + 3)
  m.addTri(i, i + 2, i + 1)
  m.addTri(i, i + 3, i + 2)
}
