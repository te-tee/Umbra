/**
 * UmbraMain.ts — entry point. Builds the world root (room, floor field, ring,
 * pedal) and runs the case loop. Reads like an orchestration table.
 * Inputs: cameraObject (the Specs camera), vertexMaterial (vertexBaseColorMaterial).
 * Must not: compute dose (Dose.ts) or move the camera (move worldRoot instead).
 */
import { CaseState } from "./CaseState"
import { FloorField } from "./FloorField"
import { FootRing } from "./FootRing"
import { Pedal } from "./Pedal"
import { Room } from "./Room"

@component
export class UmbraMain extends BaseScriptComponent {
  @input
  @hint("The Specs camera (Camera Object)")
  cameraObject!: SceneObject

  @input
  @hint("Vertex-colour material (vertexBaseColorMaterial)")
  vertexMaterial!: Material

  @input
  @hint("Floor height relative to the head at start, cm")
  floorY: number = -160

  @input
  @hint("Seconds the beam runs per pedal press")
  stepSeconds: number = 6

  @input
  @hint("C-arm angle for the fluoro step, degrees (+ = LAO)")
  fluoroAngleDeg: number = 30

  @input
  debugColliders: boolean = false

  readonly state: CaseState = new CaseState()
  worldRoot!: SceneObject
  room!: Room
  field!: FloorField
  ring!: FootRing
  pedal!: Pedal
  private ready: boolean = false

  onAwake(): void {
    if (!this.cameraObject || !this.vertexMaterial) {
      print("UmbraMain: cameraObject and vertexMaterial must be wired in the Inspector.")
      return
    }
    this.worldRoot = global.scene.createSceneObject("WorldRoot")
    this.worldRoot.setParent(this.sceneObject)

    const additive = this.vertexMaterial.clone()
    additive.mainPass.blendMode = BlendMode.Add
    additive.mainPass.depthWrite = false

    const f = this.floorY
    this.room = new Room(this.worldRoot, this.vertexMaterial, f)
    this.field = new FloorField(this.worldRoot, additive, f)
    this.ring = new FootRing(this.worldRoot, this.vertexMaterial, f)
    this.pedal = new Pedal(this.worldRoot, this.vertexMaterial, new vec3(45, f + 95, -105), () => this.onPedal())

    this.state.tubeAngleDeg = this.fluoroAngleDeg
    this.room.setTubeAngle(this.state.tubeAngleDeg)

    if (this.debugColliders) this.setColliderDebugAll(this.worldRoot)
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
    this.ready = true
  }

  private onStart(): void {
    if (!this.ready) return
    this.pedal.bind()
  }

  /** Pedal tap: start the current step's beam (ignored while one runs). */
  onPedal(): void {
    if (this.state.startBeam(this.stepSeconds)) this.pedal.setReady(false)
  }

  /** User head position in the world-root frame. */
  userLocalPosition(): vec3 {
    const p = this.cameraObject.getTransform().getWorldPosition()
    return this.worldRoot.getTransform().getInvertedWorldTransform().multiplyPoint(p)
  }

  private onUpdate(): void {
    if (!this.ready) return
    const dt = getDeltaTime()
    if (this.state.tick(dt)) this.pedal.setReady(true)
    this.field.update(dt, this.state, this.state.beamElapsed)
    this.ring.update(this.userLocalPosition(), this.state)
  }

  private setColliderDebugAll(root: SceneObject): void {
    const c = root.getComponent("Physics.ColliderComponent") as ColliderComponent
    if (c) c.debugDrawEnabled = true
    for (let i = 0; i < root.getChildrenCount(); i++) this.setColliderDebugAll(root.getChild(i))
  }
}
