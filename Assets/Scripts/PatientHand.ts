/**
 * PatientHand.ts — the comfort moment. A soft floor spot by the patient's
 * hand; inside it the hand glows cyan and can be pinched to take it, or is
 * taken by staying DWELL_S (an inner ring fills while it counts). Stepping out
 * of the spot lets go. Only active after the patient has asked.
 * N3: takeable (glow, pinch, dwell) only while main says so = beam off, no
 * countdown. Cyan means "touch this", so it never invites touching during an
 * exposure. Holding on into the beam is allowed until main calls release().
 * Must not: compute dose or play audio (main reacts to onTaken/onReleased).
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { ISO_Z } from "./Dose"
import { CYAN, ColorMesh, RGBA } from "./MeshKit"

export const SPOT_RADIUS_CM = 45
/** Staying in the spot this long takes the hand without a pinch. */
export const DWELL_S = 1.5
const FILL_SEGMENTS = 40
const BLACK: RGBA = [0, 0, 0, 1] // additive: invisible
export const HAND_SKIN: RGBA = [0.8, 0.6, 0.5, 1]
/** The hand rests at the near table edge, at the end of the patient's arm (x, z offset from the source, height above floor). */
export const HAND_X = -20
export const HAND_DZ = 26
/** The "stand here to hold the hand" circle sits this far out from the hand toward the nurse (play-test 2026-12-05: 55 left no room behind the shield). Debrief.BEDSIDE_REF must match (r2_debrief_verdict checks it). */
export const SPOT_OUT_CM = 75
export const HAND_HEIGHT = 105
/** Where the patient's forearm meets the hand, relative to the hand. */
export const WRIST_DX = -6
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
  /** Main: true only between runs (beam off, no countdown). */
  takeable: boolean = true
  private hand: ColorMesh
  private glowing: boolean = false
  private dwell: number = 0
  private fill: ColorMesh
  private litSegments: number = 0
  private onTaken: () => void
  private onReleased: () => void

  constructor(parent: SceneObject, material: Material, additive: Material, floorY: number, onTaken: () => void, onReleased: () => void) {
    this.onTaken = onTaken
    this.onReleased = onReleased
    const hx = HAND_X
    const hz = ISO_Z + HAND_DZ
    this.spotX = hx
    this.spotZ = hz + SPOT_OUT_CM

    this.hand = new ColorMesh()
    this.hand.addEllipsoid(0, 0, 0, 7, 3, 5, HAND_SKIN) // palm
    for (let i = 0; i < 4; i++) this.hand.addLimb(new vec3(4, 0, -3.6 + i * 2.4), new vec3(12, -0.5, -3.9 + i * 2.6), 1.2, 1, HAND_SKIN)
    this.hand.addLimb(new vec3(0, 0, 3), new vec3(6, -0.5, 8), 1.5, 1.1, HAND_SKIN) // thumb
    this.hand.addLimb(new vec3(WRIST_DX, 0, 0), new vec3(-2, 0, 0), 3.2, 3.2, HAND_SKIN) // wrist
    this.handObject = this.hand.build(parent, "PatientHand", material)
    this.handObject.getTransform().setLocalPosition(new vec3(hx, floorY + HAND_HEIGHT, hz))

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

    // Inner ring that fills while the user stays in the spot.
    this.fill = new ColorMesh()
    const fin = SPOT_RADIUS_CM - 11, fout = SPOT_RADIUS_CM - 5
    for (let s = 0; s < FILL_SEGMENTS; s++) {
      const i = this.fill.vertexCount
      for (const e of [s, s + 1]) {
        const a = (e / FILL_SEGMENTS) * Math.PI * 2
        this.fill.addVertex(Math.cos(a) * fin, 0, Math.sin(a) * fin, 0, 1, 0, BLACK)
        this.fill.addVertex(Math.cos(a) * fout, 0, Math.sin(a) * fout, 0, 1, 0, BLACK)
      }
      this.fill.addTri(i, i + 2, i + 1)
      this.fill.addTri(i + 1, i + 2, i + 3)
    }
    this.fill.build(this.spotObject, "HandSpotFill", additive)
  }

  /** 0..1: how far the stay-in-the-spot count has got (1 while holding). */
  get progress(): number {
    return this.holding ? 1 : Math.min(1, this.dwell / DWELL_S)
  }

  /** Subscribe from OnStartEvent (IK init-order rule). */
  bind(): void {
    this.interactable.onTriggerStart.add(() => {
      this.take()
    })
  }

  private take(): void {
    if (!this.active || !this.takeable || !this.inSpot || this.holding) return
    this.holding = true
    this.setGlow(false)
    this.onTaken()
  }

  /** The patient has asked: show the spot, allow taking the hand. */
  activate(): void {
    this.active = true
    this.spotObject.enabled = true
  }

  /** Let go on main's word (beam fired while holding). Leaving the spot is still the normal way. */
  release(): void {
    if (!this.holding) return
    this.holding = false
    this.dwell = 0
    this.onReleased()
  }

  /** Reset for a new run. */
  reset(): void {
    this.active = false
    this.holding = false
    this.dwell = 0
    this.spotObject.enabled = false
    this.setGlow(false)
    this.showProgress()
  }

  /** userLocal = user head position in the world-root frame. */
  update(userLocal: vec3, dt: number): void {
    const dx = userLocal.x - this.spotX
    const dz = userLocal.z - this.spotZ
    this.inSpot = dx * dx + dz * dz <= SPOT_RADIUS_CM * SPOT_RADIUS_CM
    if (this.holding && !this.inSpot) {
      this.holding = false
      this.onReleased()
    }
    this.dwell = this.active && this.takeable && this.inSpot && !this.holding ? this.dwell + dt : 0
    if (this.dwell >= DWELL_S) this.take()
    this.showProgress()
    this.setGlow(this.active && this.takeable && this.inSpot && !this.holding)
    // The cyan floor spot means "stand here to hold the hand": hide it with the beam on.
    const showSpot = this.active && this.takeable
    if (this.spotObject.enabled !== showSpot) this.spotObject.enabled = showSpot
  }

  private showProgress(): void {
    const lit = Math.floor(this.progress * FILL_SEGMENTS)
    if (lit === this.litSegments) return
    this.litSegments = lit
    for (let v = 0; v < FILL_SEGMENTS * 4; v++) this.fill.setColor(v, v < lit * 4 ? CYAN : BLACK)
    this.fill.commit()
  }

  private setGlow(on: boolean): void {
    if (on === this.glowing) return
    this.glowing = on
    this.hand.setColorAll(on ? CYAN : HAND_SKIN)
    this.hand.commit()
  }
}
