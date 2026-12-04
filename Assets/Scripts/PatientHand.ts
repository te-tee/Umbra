/**
 * PatientHand.ts — the comfort moment. A soft floor spot by the patient's
 * hand; inside it the hand glows cyan and can be pinched to take it; stepping
 * out of the spot lets go. Only active after the patient has asked.
 * Must not: compute dose or play audio (main reacts to onTaken/onReleased).
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { ISO_Z } from "./Dose"
import { CYAN, ColorMesh, RGBA } from "./MeshKit"

export const SPOT_RADIUS_CM = 45
const HAND_SKIN: RGBA = [0.75, 0.72, 0.68, 1]
const SPOT_DIM: RGBA = [0.08, 0.25, 0.3, 1] // faint cyan ring on the floor (additive-safe)

export class PatientHand {
  readonly handObject: SceneObject
  readonly spotObject: SceneObject
  readonly interactable: Interactable
  /** Spot centre on the floor (world-root frame). */
  readonly spotX: number
  readonly spotZ: number
  active: boolean = false
  holding: boolean = false
  inSpot: boolean = false
  private hand: ColorMesh
  private glowing: boolean = false
  private onTaken: () => void
  private onReleased: () => void

  constructor(parent: SceneObject, material: Material, floorY: number, onTaken: () => void, onReleased: () => void) {
    this.onTaken = onTaken
    this.onReleased = onReleased
    // Patient's hand rests at the near table edge, by the head end.
    const hx = -70
    const hz = ISO_Z + 32
    this.spotX = hx
    this.spotZ = hz + 55

    this.hand = new ColorMesh()
    this.hand.addBox(0, 0, 0, 7, 3, 5, HAND_SKIN) // palm
    this.hand.addBox(9, 0, 0, 3, 2, 4, HAND_SKIN) // fingers
    this.handObject = this.hand.build(parent, "PatientHand", material)
    this.handObject.getTransform().setLocalPosition(new vec3(hx, floorY + 104, hz))

    const collider = this.handObject.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(30, 20, 30) // forgiving target
    collider.shape = shape
    this.interactable = this.handObject.createComponent(Interactable.getTypeName()) as Interactable

    const spot = new ColorMesh()
    const seg = 40, rin = SPOT_RADIUS_CM - 3, rout = SPOT_RADIUS_CM
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2
      spot.addVertex(Math.cos(a) * rin, 0, Math.sin(a) * rin, 0, 1, 0, SPOT_DIM)
      spot.addVertex(Math.cos(a) * rout, 0, Math.sin(a) * rout, 0, 1, 0, SPOT_DIM)
    }
    for (let s = 0; s < seg; s++) {
      const i0 = s * 2
      spot.addTri(i0, i0 + 2, i0 + 1)
      spot.addTri(i0 + 1, i0 + 2, i0 + 3)
    }
    this.spotObject = spot.build(parent, "HandSpot", material)
    this.spotObject.getTransform().setLocalPosition(new vec3(this.spotX, floorY + 0.8, this.spotZ))
    this.spotObject.enabled = false
  }

  /** Subscribe from OnStartEvent (IK init-order rule). */
  bind(): void {
    this.interactable.onTriggerStart.add(() => {
      if (this.active && this.inSpot && !this.holding) {
        this.holding = true
        this.onTaken()
      }
    })
  }

  /** The patient has asked: show the spot, allow taking the hand. */
  activate(): void {
    this.active = true
    this.spotObject.enabled = true
  }

  /** Reset for a new run. */
  reset(): void {
    this.active = false
    this.holding = false
    this.spotObject.enabled = false
    this.setGlow(false)
  }

  /** userLocal = user head position in the world-root frame. */
  update(userLocal: vec3): void {
    const dx = userLocal.x - this.spotX
    const dz = userLocal.z - this.spotZ
    this.inSpot = dx * dx + dz * dz <= SPOT_RADIUS_CM * SPOT_RADIUS_CM
    if (this.holding && !this.inSpot) {
      this.holding = false
      this.onReleased()
    }
    this.setGlow(this.active && this.inSpot && !this.holding)
  }

  private setGlow(on: boolean): void {
    if (on === this.glowing) return
    this.glowing = on
    this.hand.setColorAll(on ? CYAN : HAND_SKIN)
    this.hand.commit()
  }
}
