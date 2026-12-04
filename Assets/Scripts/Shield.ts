/**
 * Shield.ts — rolling lead shield (80 x 180 cm). Pinch-grab and drag; it only
 * slides on the floor and auto-turns to face the scatter source, so the user
 * decides WHERE it goes, never its angle. Publishes its floor footprint as a
 * ShieldSegment for dose() (rule 3).
 * Must not: compute dose.
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import { ISO_X, ISO_Z } from "./Dose"
import type { ShieldSegment } from "./Dose"
import { ColorMesh, RGBA } from "./MeshKit"

const HALF_W = 40
const HEIGHT = 180
const GLASS: RGBA = [0.55, 0.8, 0.95, 1]
const FRAME: RGBA = [0.2, 0.9, 1.0, 1] // cyan frame = interactable
/** Handle (collider centre) sits at mid-panel height above the floor. */
const HANDLE_Y = 105

export class Shield {
  readonly sceneObject: SceneObject
  readonly interactable: Interactable
  readonly manipulation: InteractableManipulation
  private panel: SceneObject
  private floorY: number
  readonly segment: ShieldSegment = { ax: 0, az: 0, bx: 0, bz: 0 }

  constructor(parent: SceneObject, material: Material, floorY: number, x: number, z: number) {
    this.floorY = floorY
    // Unrotated handle carries collider + IK; the visual panel child does the yaw.
    const root = global.scene.createSceneObject("Shield")
    root.setParent(parent)
    root.getTransform().setLocalPosition(new vec3(x, floorY + HANDLE_Y, z))
    this.sceneObject = root

    this.panel = global.scene.createSceneObject("ShieldPanel")
    this.panel.setParent(root)
    this.panel.getTransform().setLocalPosition(new vec3(0, -HANDLE_Y, 0))
    const m = new ColorMesh()
    m.addBox(0, HEIGHT / 2 + 15, 0, HALF_W - 3, HEIGHT / 2 - 3, 1.5, GLASS) // glass
    m.addBox(0, HEIGHT + 13, 0, HALF_W, 2.5, 2.5, FRAME) // top rail
    m.addBox(-HALF_W, HEIGHT / 2 + 15, 0, 2.5, HEIGHT / 2, 2.5, FRAME)
    m.addBox(HALF_W, HEIGHT / 2 + 15, 0, 2.5, HEIGHT / 2, 2.5, FRAME)
    m.addBox(0, 8, 0, HALF_W + 5, 7, 18, [0.4, 0.42, 0.45, 1]) // wheeled base
    m.build(this.panel, "ShieldMesh", material)

    const collider = root.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(HALF_W * 2 + 10, HEIGHT, HALF_W * 2 + 10)
    collider.shape = shape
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

  /** Floor position (world-root frame). */
  get position(): vec3 {
    return this.sceneObject.getTransform().getLocalPosition()
  }
}
