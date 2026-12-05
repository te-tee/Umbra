/**
 * Room.ts — the virtual cath lab. R1: imported CC-BY models (doctor, patient,
 * C-arm arc + collar on a ceiling column, monitors, ECG, IV stand, crash cart),
 * each with its own placement; code-built stand-ins when a model is not wired.
 * Table along X, near edge 1.2 m in front of the user (z = -120), patient head
 * at -x, cardiologist on the far (operator, -z) side at the hip, C-arm arc
 * pivoting about the table axis through the scatter source (LAO/RAO).
 * Everything in cm, world-root frame. Code-built colours stay light (additive display).
 * Must not: compute dose.
 */
import { ISO_X, ISO_Z } from "./Dose"
import { ColorMesh, RGBA } from "./MeshKit"
import { HAND_DZ, HAND_HEIGHT, HAND_SKIN, HAND_X, WRIST_DX } from "./PatientHand"
import { alignBone, poseDoctor, posePatient } from "./RigPose"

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
const SCREEN: RGBA = [0.16, 0.2, 0.26, 1] // faint slate: visible on additive, text reads on top

/**
 * Optional imported models (R1: CC-BY Sketchfab GLBs, credited on the sources card).
 * Each has its own placement below because the downloads differ in units and axes.
 */
export interface RoomModels {
  table: ObjectPrefab | null
  /** Standing patient (striped pyjamas, cm, feet at origin): laid on the table, arms hidden. */
  patient: ObjectPrefab | null
  /** Doctor in scrubs + mask (cm, T-pose, faces +z): posed at the table, apron shell added. */
  operator: ObjectPrefab | null
  /** Moving C-arm arc with tube + detector (split from the mobile C-arm GLB; metres). */
  cArm: ObjectPrefab | null
  /** Static collar the arc slides through (same source GLB). */
  collar: ObjectPrefab | null
  ceilingMonitors: ObjectPrefab | null
  ecg: ObjectPrefab | null
  iv: ObjectPrefab | null
  cart: ObjectPrefab | null
}

interface Placement {
  pos: vec3
  rot?: quat
  scale?: number
}

function v(x: number, y: number, z: number): vec3 {
  return new vec3(x, y, z)
}

function rotY(deg: number): quat {
  return quat.angleAxis((deg * Math.PI) / 180, vec3.up())
}

function rotX(deg: number): quat {
  return quat.angleAxis((deg * Math.PI) / 180, vec3.right())
}

/** Arc GLB (scale 100 = cm): the beam axis sits at model (22, 105, 0); the C plane is model XY. */
const ARC_BEAM = v(22, 105, 0)
/** Turns the C plane to world YZ (patient lies through it along X) with its back on the far side. */
const ARC_ROT = rotY(-90)
const RUNTIME_IMPORT_SCALE = 0.01
/** Cardiologist at the patient's hip, far side, clear of the C-arm's swing (x ±30 around ISO_X). */
export const OPERATOR_X = 40

export class Room {
  readonly sceneObject: SceneObject
  readonly cArmPivot: SceneObject
  /** World point the doctor's voice comes from (head height). */
  readonly doctorHead: SceneObject
  /** Front of the ceiling monitor bank (for the beam-state label). */
  readonly monitorAnchor: vec3
  private shownAngle: number = 0
  private targetAngle: number = 0

  constructor(parent: SceneObject, material: Material, additive: Material, floorY: number, models: RoomModels) {
    const root = global.scene.createSceneObject("Room")
    root.setParent(parent)
    this.sceneObject = root
    const f = floorY
    const oz = ISO_Z - 65 // cardiologist

    this.place(root, "Table", models.table, { pos: v(0, f, ISO_Z) }, material, (m) => buildTable(m, f))

    if (models.patient) {
      // Feet at the foot end (+x), lying face up, head toward -x; arms hidden (RigPose).
      const lie = rotY(90).multiply(rotX(-90))
      const p = this.instance(root, "Patient", models.patient, { pos: v(0, f + TABLE_TOP, ISO_Z), rot: lie, scale: 1.45 })
      posePatient(p)
      // The rig's root carries a large internal offset: snap the head onto the pillow end instead.
      alignBone(p, "Head_06", root.getTransform().getWorldTransform().multiplyPoint(v(-84, f + TABLE_TOP + 17, ISO_Z)))
      const drape = new ColorMesh()
      buildDrape(drape, f + TABLE_TOP)
      drape.build(root, "PatientDrape", material)
    } else {
      this.place(root, "Patient", null, { pos: v(5, f + TABLE_TOP, ISO_Z) }, material, (m) => buildPatient(m, f + TABLE_TOP))
    }

    if (models.operator) {
      const d = this.instance(root, "Cardiologist", models.operator, { pos: v(OPERATOR_X, f, oz) })
      poseDoctor(d)
      const apron = new ColorMesh()
      buildApron(apron, f, OPERATOR_X, oz)
      apron.build(root, "CardiologistApron", material)
    } else {
      this.place(root, "Cardiologist", null, { pos: v(15, f, oz) }, material, (m) => buildOperator(m, f, oz))
    }
    const head = global.scene.createSceneObject("DoctorHead")
    head.setParent(root)
    head.getTransform().setLocalPosition(v(models.operator ? OPERATOR_X : 15, f + 165, oz))
    this.doctorHead = head

    // Operator's three shields: ceiling glass (beside the C-arm, in front of the doctor's head), table skirt, side barrier
    const glass = new ColorMesh()
    pane(glass, v(models.operator ? 32 : -5, f + 175, ISO_Z - 45), 26, 25, false)
    pane(glass, v(10, f + 45, ISO_Z - 31), 55, 40, false)
    pane(glass, v(-45, f + 90, oz - 10), 30, 45, true)
    glass.build(root, "OperatorShields", additive)

    // C-arm pivots about the X axis through the scatter source (chest height)
    const pivot = global.scene.createSceneObject("CArmPivot")
    pivot.setParent(root)
    const iso = v(ISO_X, f + TABLE_TOP + 10, ISO_Z)
    pivot.getTransform().setLocalPosition(iso)
    this.cArmPivot = pivot
    const arcPlace: Placement = { pos: ARC_ROT.multiplyVec3(ARC_BEAM).uniformScale(-1), rot: ARC_ROT, scale: 100 }
    this.place(pivot, "CArm", models.cArm, arcPlace, material, buildCArm)
    if (models.cArm && models.collar) {
      // The collar stays put (ceiling-mounted) while the arc slides through it.
      const mount = global.scene.createSceneObject("CArmMount")
      mount.setParent(root)
      mount.getTransform().setLocalPosition(iso)
      this.instance(mount, "CArmCollar", models.collar, arcPlace)
      const column = new ColorMesh()
      buildCeilingMount(column, f, iso)
      column.build(root, "CArmCeilingMount", material)
    }

    // Lab equipment around the table (scenery only).
    // Bank hangs behind the doctor facing the nurse; screen centres measured in preview (holder frame, cm).
    const mon: Placement = { pos: v(-10, f + 262, ISO_Z - 175), scale: 80 }
    const screens = [v(32.8, -73, 30.2), v(77.5, -73, 29.4)]
    this.monitorAnchor = mon.pos.add(screens[0]).add(v(0, 0, 0.8))
    if (models.ceilingMonitors) {
      this.instance(root, "CeilingMonitors", models.ceilingMonitors, mon)
      const glow = new ColorMesh() // black screens vanish on an additive display: give them a faint slate image
      for (const c of screens) glow.addBox(mon.pos.x + c.x, mon.pos.y + c.y, mon.pos.z + c.z, 18.5, 12.5, 0.2, SCREEN)
      glow.build(root, "MonitorScreens", material)
    }
    if (models.ecg) this.instance(root, "EcgMonitor", models.ecg, { pos: v(-155, f, ISO_Z - 55), rot: rotY(60), scale: 100 })
    if (models.iv) this.instance(root, "IvStand", models.iv, { pos: v(-120, f, ISO_Z + 48), scale: 150 })
    if (models.cart) this.instance(root, "CrashCart", models.cart, { pos: v(-185, f + 73, ISO_Z - 150), rot: rotY(20), scale: 100 })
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

  /** Instantiate the model under a holder with the given placement; returns the holder. */
  private instance(parent: SceneObject, name: string, prefab: ObjectPrefab, at: Placement): SceneObject {
    const holder = global.scene.createSceneObject(name)
    holder.setParent(parent)
    const t = holder.getTransform()
    t.setLocalPosition(at.pos)
    if (at.rot) t.setLocalRotation(at.rot)
    // Runtime-instantiated GLB prefabs come in 100× larger than the same prefab placed in
    // the editor (measured 2026-12-05), so placements are authored in editor scale × 0.01.
    const k = (at.scale || 1) * RUNTIME_IMPORT_SCALE
    t.setLocalScale(new vec3(k, k, k))
    prefab.instantiate(holder)
    return holder
  }

  /** Instantiate the model, or build the stand-in (authored in the parent's frame). */
  private place(
    parent: SceneObject,
    name: string,
    prefab: ObjectPrefab | null,
    at: Placement,
    material: Material,
    build: (m: ColorMesh) => void,
  ): void {
    if (prefab) {
      this.instance(parent, name, prefab, at)
      return
    }
    const m = new ColorMesh()
    build(m)
    m.build(parent, name, material)
  }
}

/** Drape over the imported patient from chest to feet + the near arm into the interactive hand. */
function buildDrape(m: ColorMesh, top: number): void {
  const z = ISO_Z
  m.addEllipsoid(-36, top + 12, z, 31, 12, 21, DRAPE) // chest
  m.addEllipsoid(0, top + 11, z, 24, 11, 19, DRAPE) // hips
  for (const s of [-1, 1]) {
    m.addLimb(v(8, top + 10, z + 8 * s), v(80, top + 8, z + 8 * s), 10, 7, DRAPE) // legs
    m.addEllipsoid(84, top + 12, z + 8 * s, 6, 10, 6, DRAPE) // feet
  }
  m.addLimb(v(-55, top + 10, z - 21), v(-18, top + 6, z - 24), 6, 4, SKIN) // far arm along the body
  const elbow = v(-40, top + 7, z + 25)
  m.addLimb(v(-58, top + 12, z + 18), elbow, 6, 4.5, SKIN)
  m.addLimb(elbow, v(HAND_X + WRIST_DX, top - TABLE_TOP + HAND_HEIGHT, z + HAND_DZ), 4.5, 3.2, SKIN)
}

/** Lead apron + thyroid collar over the imported doctor's scrubs. */
function buildApron(m: ColorMesh, f: number, x: number, z: number): void {
  m.addLimb(v(x, f + 62, z), v(x, f + 108, z), 24, 20, APRON) // skirt (covers the hips)
  m.addLimb(v(x, f + 108, z), v(x, f + 136, z), 17, 19, APRON) // chest
  m.addLimb(v(x, f + 146, z), v(x, f + 152, z), 7, 7, APRON) // thyroid collar
}

/** Ceiling column + rail holding the C-arm collar (behind the C-arm, far side). */
function buildCeilingMount(m: ColorMesh, f: number, iso: vec3): void {
  const back = iso.add(ARC_ROT.multiplyVec3(v(-104, 110, 0).sub(ARC_BEAM)))
  const ceiling = f + 290
  m.addLimb(back, v(back.x, ceiling, back.z), 8, 8, WHITE)
  m.addLimb(v(back.x - 120, ceiling, back.z), v(back.x + 120, ceiling, back.z), 6, 6, STEEL)
}

/** 200 x 60 cm top at 100 cm, on a pedestal. */
/** Table top x = -112..93: 25 cm longer at the head end than R1 so the imported patient's head (pinned at x = -84) rests on it. */
function buildTable(m: ColorMesh, f: number): void {
  const top = f + TABLE_TOP
  m.addLimb(v(-107, top - 6, ISO_Z - 20), v(88, top - 6, ISO_Z - 20), 5, 5, WHITE)
  m.addLimb(v(-107, top - 6, ISO_Z + 20), v(88, top - 6, ISO_Z + 20), 5, 5, WHITE)
  m.addBox(-9.5, top - 5, ISO_Z, 102.5, 4, 22, WHITE)
  m.addEllipsoid(-90, top + 3, ISO_Z, 16, 5, 17, WHITE) // pillow under the head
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
