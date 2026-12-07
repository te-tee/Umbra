/**
 * GhostNurse.ts — R4: "you" in a replay. Uses the nurse model when it is wired
 * ("Nurse Surgical Rigged", bachelorgkv, CC BY 4.0): arms posed down from its T-pose
 * (RigPose), the right arm turned toward the patient's hand while you held it. Without
 * the model it falls back to a simple rounded figure in soft white glass.
 * Feet at the pose; faces the recorded direction (0 = +z).
 * Must not: know about runs or timing (UmbraMain sets the pose each frame).
 */
import { ColorMesh, RGBA } from "./MeshKit"
import { findDescendant, stopAnimations, turnBone } from "./RigPose"

const GLASS_WHITE: RGBA = [0.82, 0.9, 0.98, 0.42]
const GLASS_HEAD: RGBA = [0.9, 0.95, 1.0, 0.5]
const SHOULDER = new vec3(-19, 138, 0) // right shoulder when facing +z (nurse's right = -x)
const ARM_LEN = 58
/** Transparent and no depth write: the fallback figure must draw after the solid room or the table paints over it. */
const ORDER_GHOST = 60
/** Measured 2026-12-07: unlike the room models, this GLB instantiates at real size (cm) at scale 1. */
const NURSE_SCALE = 1
/** Head top to toes, cm. */
const NURSE_HEIGHT = 165

export class GhostNurse {
  readonly root: SceneObject
  /** True when the nurse model is used (false = fallback figure). */
  readonly usesModel: boolean
  private floorY: number
  private yaw: number = 0
  // Fallback figure.
  private armPivot: SceneObject | null = null
  // Model: the right upper-arm bone, its rest (arms-down) local rotation, and the hand bone.
  private armBone: SceneObject | null = null
  private handBone: SceneObject | null = null
  private armRest: quat | null = null

  constructor(parent: SceneObject, base: Material, floorY: number, model: ObjectPrefab | null = null) {
    this.floorY = floorY
    this.root = global.scene.createSceneObject("GhostNurse")
    this.root.setParent(parent)
    this.usesModel = !!model
    if (model) this.buildModel(model)
    else this.buildFigure(base)
    this.root.enabled = false
  }

  private buildModel(model: ObjectPrefab): void {
    const holder = global.scene.createSceneObject("GhostNurseModel")
    holder.setParent(this.root)
    holder.getTransform().setLocalScale(new vec3(NURSE_SCALE, NURSE_SCALE, NURSE_SCALE))
    model.instantiate(holder)
    stopAnimations(holder)
    this.standUp(holder)
    // T-pose → arms down (world axes: the root still faces its rest direction here).
    const rr = this.root.getTransform().getWorldRotation()
    const fwd = rr.multiplyVec3(new vec3(0, 0, 1))
    turnBone(holder, "LeftArm_", fwd, -75)
    turnBone(holder, "RightArm_", fwd, 75)
    this.armBone = findDescendant(holder, "RightArm_")
    this.handBone = findDescendant(holder, "RightHand_")
    if (this.armBone) this.armRest = this.armBone.getTransform().getLocalRotation()
  }

  /**
   * The GLB arrives lying down, offset and scaled oddly (its root transform). Measure it by its bones
   * and fix it: head above the feet (+y), NURSE_HEIGHT tall, facing +z (from the shoulders), feet at y = 0.
   */
  private standUp(holder: SceneObject): void {
    const ht = holder.getTransform()
    const inv = () => this.root.getTransform().getInvertedWorldTransform()
    const at = (part: string): vec3 | null => {
      const b = findDescendant(holder, part)
      return b ? inv().multiplyPoint(b.getTransform().getWorldPosition()) : null
    }
    const feet = (): vec3 | null => {
      const l = at("LeftToe_End"), r = at("RightToe_End")
      return l && r ? l.add(r).uniformScale(0.5) : null
    }
    let head = at("HeadTop_End"), mid = feet()
    if (!head || !mid) return
    // 1. Up.
    ht.setLocalRotation(quat.rotationFromTo(head.sub(mid).normalize(), vec3.up()).multiply(ht.getLocalRotation()))
    ht.setLocalPosition(quat.rotationFromTo(head.sub(mid).normalize(), vec3.up()).multiplyVec3(ht.getLocalPosition()))
    // 2. Height.
    head = at("HeadTop_End") as vec3
    mid = feet() as vec3
    const k = NURSE_HEIGHT / head.sub(mid).length
    ht.setLocalScale(ht.getLocalScale().uniformScale(k))
    ht.setLocalPosition(ht.getLocalPosition().uniformScale(k))
    // 3. Face +z: left shoulder minus right shoulder is the model's left; forward = left × up.
    const ls = at("LeftArm_"), rs = at("RightArm_")
    if (ls && rs) {
      const left = ls.sub(rs)
      const f = left.cross(vec3.up())
      const turn = quat.angleAxis(-Math.atan2(f.x, f.z), vec3.up())
      ht.setLocalRotation(turn.multiply(ht.getLocalRotation()))
      ht.setLocalPosition(turn.multiplyVec3(ht.getLocalPosition()))
    }
    // 4. Feet on the floor at the root's origin.
    mid = feet() as vec3
    const toes = Math.min((at("LeftToe_End") as vec3).y, (at("RightToe_End") as vec3).y)
    ht.setLocalPosition(ht.getLocalPosition().sub(new vec3(mid.x, toes, mid.z)))
  }

  private buildFigure(base: Material): void {
    const mat = base.clone()
    mat.mainPass.blendMode = BlendMode.Normal
    mat.mainPass.depthTest = true
    mat.mainPass.depthWrite = false
    const body = new ColorMesh()
    // Legs, hips, torso, neck, head, left arm (feet at y = 0, facing +z).
    body.addLimb(new vec3(-8, 4, 0), new vec3(-8, 82, 0), 6, 7.5, GLASS_WHITE)
    body.addLimb(new vec3(8, 4, 0), new vec3(8, 82, 0), 6, 7.5, GLASS_WHITE)
    body.addEllipsoid(0, 92, 0, 17, 12, 11, GLASS_WHITE)
    body.addEllipsoid(0, 118, 0, 19, 22, 11, GLASS_WHITE)
    body.addLimb(new vec3(0, 140, 0), new vec3(0, 147, 0), 5, 5, GLASS_WHITE)
    body.addEllipsoid(0, 158, 1, 9, 11, 10, GLASS_HEAD)
    body.addLimb(new vec3(-SHOULDER.x, SHOULDER.y, 0), new vec3(-SHOULDER.x - 2, SHOULDER.y - ARM_LEN, 2), 4.5, 3.5, GLASS_WHITE)
    setOrder(body.build(this.root, "GhostBody", mat))
    // Right arm on its own pivot at the shoulder; hangs down (-y) at rest.
    this.armPivot = global.scene.createSceneObject("GhostArmPivot")
    this.armPivot.setParent(this.root)
    this.armPivot.getTransform().setLocalPosition(SHOULDER)
    const arm = new ColorMesh()
    arm.addLimb(new vec3(0, 0, 0), new vec3(0, -ARM_LEN, 0), 4.5, 3.5, GLASS_WHITE)
    arm.addEllipsoid(0, -ARM_LEN - 3, 0, 3.5, 5, 3, GLASS_WHITE) // hand
    setOrder(arm.build(this.armPivot, "GhostArm", mat))
  }

  get visible(): boolean {
    return this.root.enabled
  }

  /** Floor position (world-root frame) of the ghost's feet. */
  get position(): vec3 {
    return this.root.getTransform().getLocalPosition()
  }

  show(on: boolean): void {
    this.root.enabled = on
  }

  /** yaw radians (0 = facing +z); null keeps the last facing. */
  setPose(x: number, z: number, yaw: number | null): void {
    const t = this.root.getTransform()
    t.setLocalPosition(new vec3(x, this.floorY, z))
    if (yaw !== null) {
      this.yaw = yaw
      t.setLocalRotation(quat.angleAxis(yaw, vec3.up()))
    }
  }

  /** Point the right arm at `targetWorld` (world space), or let it hang (null). */
  setReach(targetWorld: vec3 | null): void {
    if (this.armBone && this.handBone && this.armRest) {
      const bt = this.armBone.getTransform()
      bt.setLocalRotation(this.armRest)
      if (!targetWorld) return
      const shoulder = bt.getWorldPosition()
      const now = this.handBone.getTransform().getWorldPosition().sub(shoulder)
      const want = targetWorld.sub(shoulder)
      if (now.length < 1 || want.length < 1) return
      bt.setWorldRotation(quat.rotationFromTo(now.normalize(), want.normalize()).multiply(bt.getWorldRotation()))
      return
    }
    if (!this.armPivot) return
    const pt = this.armPivot.getTransform()
    if (!targetWorld) {
      pt.setLocalRotation(quat.quatIdentity())
      return
    }
    // Target in the figure's local frame (world → root), relative to the shoulder.
    const local = this.root.getTransform().getInvertedWorldTransform().multiplyPoint(targetWorld)
    const rel = local.sub(SHOULDER)
    if (rel.length < 1) return
    pt.setLocalRotation(quat.rotationFromTo(new vec3(0, -1, 0), rel.normalize()))
  }
}

function setOrder(o: SceneObject): void {
  const v = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
  if (v) v.renderOrder = ORDER_GHOST
}
