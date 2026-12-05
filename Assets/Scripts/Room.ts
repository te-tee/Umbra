/**
 * Room.ts — the virtual cath lab: table, awake patient, cardiologist, C-arm and
 * the doctor's three shields (scenery). Each of the four objects uses a
 * generated model prefab when one is wired, else a smooth code-built stand-in.
 * Table along X, near edge 1.2 m in front of the user (z = -120), patient head
 * at -x, cardiologist on the far (operator, -z) side, C-arm pivoting about the
 * table axis through the scatter source. Everything in cm, world-root frame.
 * Colours stay light: the display is additive.
 * Must not: compute dose.
 */
import { ISO_X, ISO_Z } from "./Dose"
import { ColorMesh, RGBA } from "./MeshKit"
import { HAND_DZ, HAND_HEIGHT, HAND_SKIN, HAND_X, WRIST_DX } from "./PatientHand"

const TABLE_TOP = 100
const WHITE: RGBA = [0.68, 0.74, 0.82, 1]
const STEEL: RGBA = [0.42, 0.5, 0.62, 1]
const SKIN: RGBA = HAND_SKIN
const DRAPE: RGBA = [0.4, 0.64, 0.7, 1]
const SCRUBS: RGBA = [0.55, 0.7, 0.9, 1]
const APRON: RGBA = [0.3, 0.68, 0.66, 1]
const TUBE: RGBA = [0.98, 0.68, 0.32, 1] // warm: the tube is where scatter starts
const PANE: RGBA = [0.05, 0.1, 0.13, 1] // additive: faint glass
const PANE_EDGE: RGBA = [0.4, 0.55, 0.62, 1]

/** Optional generated models. Authored in cm, origin at floor/rest point, facing the user (+z). */
export interface RoomModels {
  table: ObjectPrefab | null
  patient: ObjectPrefab | null
  operator: ObjectPrefab | null
  /** Origin at the scatter source (the C-arm pivot). */
  cArm: ObjectPrefab | null
}

function v(x: number, y: number, z: number): vec3 {
  return new vec3(x, y, z)
}

export class Room {
  readonly sceneObject: SceneObject
  readonly cArmPivot: SceneObject
  private shownAngle: number = 0
  private targetAngle: number = 0

  constructor(parent: SceneObject, material: Material, additive: Material, floorY: number, models: RoomModels) {
    const root = global.scene.createSceneObject("Room")
    root.setParent(parent)
    this.sceneObject = root
    const f = floorY
    const oz = ISO_Z - 65 // cardiologist

    this.place(root, "Table", models.table, v(0, f, ISO_Z), material, (m) => buildTable(m, f))
    this.place(root, "Patient", models.patient, v(5, f + TABLE_TOP, ISO_Z), material, (m) => buildPatient(m, f + TABLE_TOP))
    this.place(root, "Cardiologist", models.operator, v(15, f, oz), material, (m) => buildOperator(m, f, oz))

    // Operator's three shields: ceiling glass, table skirt, side barrier
    const glass = new ColorMesh()
    pane(glass, v(-5, f + 175, ISO_Z - 45), 30, 25, false)
    pane(glass, v(10, f + 45, ISO_Z - 31), 55, 40, false)
    pane(glass, v(-45, f + 90, oz - 10), 30, 45, true)
    glass.build(root, "OperatorShields", additive)

    // C-arm pivots about the X axis through the scatter source (chest height)
    const pivot = global.scene.createSceneObject("CArmPivot")
    pivot.setParent(root)
    pivot.getTransform().setLocalPosition(v(ISO_X, f + TABLE_TOP + 10, ISO_Z))
    this.cArmPivot = pivot
    this.place(pivot, "CArm", models.cArm, vec3.zero(), material, buildCArm)
  }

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

  /** Instantiate the model at `pos`, or build the stand-in (authored in the parent's frame). */
  private place(
    parent: SceneObject,
    name: string,
    prefab: ObjectPrefab | null,
    pos: vec3,
    material: Material,
    build: (m: ColorMesh) => void,
  ): void {
    if (prefab) {
      const holder = global.scene.createSceneObject(name)
      holder.setParent(parent)
      holder.getTransform().setLocalPosition(pos)
      prefab.instantiate(holder)
      return
    }
    const m = new ColorMesh()
    build(m)
    m.build(parent, name, material)
  }
}

/** 200 x 60 cm top at 100 cm, on a pedestal. */
function buildTable(m: ColorMesh, f: number): void {
  const top = f + TABLE_TOP
  m.addLimb(v(-82, top - 6, ISO_Z - 20), v(88, top - 6, ISO_Z - 20), 5, 5, WHITE)
  m.addLimb(v(-82, top - 6, ISO_Z + 20), v(88, top - 6, ISO_Z + 20), 5, 5, WHITE)
  m.addBox(3, top - 5, ISO_Z, 90, 4, 22, WHITE)
  m.addLimb(v(40, f + 8, ISO_Z), v(40, top - 12, ISO_Z), 15, 12, STEEL)
  m.addEllipsoid(40, f + 5, ISO_Z, 38, 6, 26, STEEL)
}

/** Awake patient lying on the table, head at -x, draped to the chest. */
function buildPatient(m: ColorMesh, top: number): void {
  const z = ISO_Z
  m.addEllipsoid(-83, top + 11, z, 11, 11, 10, SKIN) // head
  m.addLimb(v(-72, top + 9, z), v(-64, top + 9, z), 5, 5, SKIN) // neck
  m.addEllipsoid(-36, top + 11, z, 30, 12, 19, DRAPE) // chest
  m.addEllipsoid(0, top + 10, z, 22, 10, 17, DRAPE) // hips
  for (const s of [-1, 1]) {
    m.addLimb(v(8, top + 9, z + 8 * s), v(76, top + 7, z + 8 * s), 9, 6, DRAPE) // legs
    m.addEllipsoid(81, top + 11, z + 8 * s, 5, 9, 5, DRAPE) // feet
  }
  // Far arm along the body; near arm ends at the wrist of the interactive hand (PatientHand).
  m.addLimb(v(-55, top + 10, z - 21), v(-18, top + 6, z - 24), 6, 4, SKIN)
  const elbow = v(-40, top + 7, z + 25)
  m.addLimb(v(-55, top + 11, z + 18), elbow, 6, 4.5, SKIN)
  m.addLimb(elbow, v(HAND_X + WRIST_DX, top - TABLE_TOP + HAND_HEIGHT, z + HAND_DZ), 4.5, 3.2, SKIN)
}

/** Cardiologist standing on the far side, facing the table (+z). */
function buildOperator(m: ColorMesh, f: number, z: number): void {
  const x = 15
  for (const s of [-1, 1]) {
    m.addLimb(v(x + 10 * s, f + 8, z), v(x + 9 * s, f + 72, z), 6, 9, SCRUBS) // legs
    m.addLimb(v(x + 21 * s, f + 138, z), v(x + 25 * s, f + 110, z + 6), 7, 5, SCRUBS) // upper arm
    m.addLimb(v(x + 25 * s, f + 110, z + 6), v(x + 12 * s, f + 112, z + 30), 5, 3.5, SKIN) // forearm
  }
  m.addLimb(v(x, f + 62, z), v(x, f + 108, z), 20, 16, APRON) // apron skirt
  m.addLimb(v(x, f + 108, z), v(x, f + 134, z), 16, 18, APRON) // apron chest
  m.addLimb(v(x, f + 148, z), v(x, f + 153, z), 6, 6, APRON) // thyroid collar
  m.addEllipsoid(x, f + 165, z, 10, 12, 10, SKIN) // head
  m.addEllipsoid(x, f + 172, z - 1, 11, 7, 11, SCRUBS) // cap
  m.addEllipsoid(x, f + 161, z + 8, 8, 5, 4, WHITE) // mask
}

/** C-arm in the pivot frame: tube below, flat detector above, arc toward the head end. */
function buildCArm(m: ColorMesh): void {
  const cy = -15, rx = 112, ry = 70, steps = 22
  let prev = v(0, cy + ry, 0)
  for (let i = 1; i <= steps; i++) {
    const a = Math.PI / 2 + (i / steps) * Math.PI
    const next = v(Math.cos(a) * rx, cy + Math.sin(a) * ry, 0)
    m.addLimb(prev, next, 6, 6, WHITE)
    prev = next
  }
  m.addLimb(v(0, -92, 0), v(0, -72, 0), 15, 12, TUBE) // X-ray tube below the table
  m.addEllipsoid(0, -71, 0, 11, 3, 11, TUBE)
  m.addBox(0, 50, 0, 20, 4, 20, STEEL) // flat detector above the patient
  m.addBox(0, 45.5, 0, 17, 0.6, 17, WHITE)
}

/** Faint glass pane with a thin bright frame; `sideways` turns it to face ±x. */
function pane(m: ColorMesh, c: vec3, halfW: number, halfH: number, sideways: boolean): void {
  const bar = (u: number, y: number, hu: number, hy: number, col: RGBA) => {
    if (sideways) m.addBox(c.x, c.y + y, c.z + u, 0.8, hy, hu, col)
    else m.addBox(c.x + u, c.y + y, c.z, hu, hy, 0.8, col)
  }
  bar(0, 0, halfW, halfH, PANE)
  bar(0, halfH, halfW, 0.8, PANE_EDGE)
  bar(0, -halfH, halfW, 0.8, PANE_EDGE)
  bar(-halfW, 0, 0.8, halfH, PANE_EDGE)
  bar(halfW, 0, 0.8, halfH, PANE_EDGE)
}
