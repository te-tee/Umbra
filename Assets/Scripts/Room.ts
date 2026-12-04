/**
 * Room.ts — grey-box cath lab (M2 stand-in; M5 swaps in generated models).
 * Table along X, near edge 1.2 m in front of the user (z = -120), patient head
 * at -x, cardiologist on the far (operator, -z) side, C-arm pivoting about the
 * table axis through the scatter source. Everything in cm, world-root frame.
 * Must not: compute dose.
 */
import { ISO_X, ISO_Z } from "./Dose"
import { ColorMesh, GREY, RGBA } from "./MeshKit"

const TABLE_TOP = 100
const PATIENT: RGBA = [0.75, 0.72, 0.68, 1]
const STAFF: RGBA = [0.45, 0.62, 0.7, 1]
const TUBE: RGBA = [0.95, 0.6, 0.25, 1] // warm: the tube is where scatter starts
const DETECTOR: RGBA = [0.7, 0.72, 0.78, 1]

export class Room {
  readonly sceneObject: SceneObject
  readonly cArmPivot: SceneObject

  constructor(parent: SceneObject, material: Material, floorY: number) {
    const root = global.scene.createSceneObject("Room")
    root.setParent(parent)
    this.sceneObject = root
    const f = floorY

    const room = new ColorMesh()
    // Table: 200 x 60 cm top at 100 cm, on a pedestal
    room.addBox(0, f + TABLE_TOP - 3, ISO_Z, 100, 3, 30, GREY)
    room.addBox(30, f + (TABLE_TOP - 6) / 2, ISO_Z, 20, (TABLE_TOP - 6) / 2, 15, GREY)
    // Patient lying on the table, head at -x
    room.addBox(5, f + TABLE_TOP + 11, ISO_Z, 75, 11, 20, PATIENT)
    room.addBox(-85, f + TABLE_TOP + 10, ISO_Z, 10, 10, 10, PATIENT)
    // Cardiologist standing on the far side, facing the table
    const oz = ISO_Z - 30 - 35
    room.addBox(15, f + 70, oz, 20, 70, 13, STAFF)
    room.addBox(15, f + 155, oz, 10, 13, 10, STAFF)
    // Operator's three shields (scenery only): ceiling glass, table skirt, side barrier
    room.addBox(-5, f + 175, ISO_Z - 45, 30, 25, 1, [0.35, 0.5, 0.6, 1])
    room.addBox(10, f + 45, ISO_Z - 31, 55, 40, 1, [0.35, 0.5, 0.6, 1])
    room.addBox(-45, f + 90, oz - 10, 1, 45, 30, [0.35, 0.5, 0.6, 1])
    room.build(root, "RoomMesh", material)

    // C-arm pivots about the X axis through the scatter source (chest height)
    const pivot = global.scene.createSceneObject("CArmPivot")
    pivot.setParent(root)
    pivot.getTransform().setLocalPosition(new vec3(ISO_X, f + TABLE_TOP + 10, ISO_Z))
    this.cArmPivot = pivot
    const arm = new ColorMesh()
    arm.addBox(0, -80, 0, 15, 10, 15, TUBE) // X-ray tube below the table
    arm.addBox(0, 50, 0, 20, 4, 20, DETECTOR) // flat detector above the patient
    arm.addBox(-110, -15, 0, 5, 75, 5, GREY) // C spine (toward the head end, clear of the table)
    arm.addBox(-55, -85, 0, 55, 5, 5, GREY)
    arm.addBox(-55, 55, 0, 55, 5, 5, GREY)
    arm.build(pivot, "CArm", material)
  }

  private shownAngle: number = 0
  private targetAngle: number = 0

  /** Snap the C-arm. + = LAO (tube toward operator side, -z), - = RAO. Rotation about +X maps -Y toward -Z. */
  setTubeAngle(deg: number): void {
    this.shownAngle = deg
    this.targetAngle = deg
    this.applyAngle()
  }

  /** Start an animated swing toward `deg` (driven by update). */
  swingTo(deg: number): void {
    this.targetAngle = deg
  }

  get isSwinging(): boolean {
    return Math.abs(this.targetAngle - this.shownAngle) > 0.01
  }

  /** Degrees per second; 60° swing ≈ 2 s. */
  update(dt: number): void {
    if (!this.isSwinging) return
    const step = 30 * dt
    const d = this.targetAngle - this.shownAngle
    this.shownAngle = Math.abs(d) <= step ? this.targetAngle : this.shownAngle + Math.sign(d) * step
    this.applyAngle()
  }

  private applyAngle(): void {
    this.cArmPivot.getTransform().setLocalRotation(quat.angleAxis((this.shownAngle * Math.PI) / 180, vec3.right()))
  }
}

