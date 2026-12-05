/**
 * ShadowEdge.ts — thin cool-white floor line around the rolling shield's shadow,
 * only while the beam is on (no pre-beam preview). The geometry comes from
 * Dose.ts (shadowOutline). Blooms and fades with the floor field. Additive.
 * Must not: own dose maths.
 */
import { DoseState, FloorPoint, ISO_X, ISO_Z, shadowOutline } from "./Dose"
import { ColorMesh, RGBA } from "./MeshKit"

/** Matches the floor field's half-size, so the edge ends where the glow ends. */
export const EDGE_HALF_SIZE_CM = 220
const HALF_WIDTH_CM = 0.8
const BLOOM_SPEED_CM_S = 600
const FADE_S = 0.4
const BLACK: RGBA = [0, 0, 0, 1]
const COLOR: RGBA = [0.75, 0.88, 1.0, 1]
const SEGMENTS = 3

export class ShadowEdge {
  readonly sceneObject: SceneObject
  /** Polyline currently drawn, [farA, A, B, farB]; empty when hidden (for tests). */
  points: FloorPoint[] = []
  private mesh: ColorMesh
  private y: number
  private fade: number = 0

  constructor(parent: SceneObject, additiveMaterial: Material, floorY: number) {
    this.y = floorY + 1.5
    this.mesh = new ColorMesh()
    for (let n = 0; n < SEGMENTS; n++) {
      const i = this.mesh.vertexCount
      for (let v = 0; v < 4; v++) this.mesh.addVertex(ISO_X, this.y, ISO_Z, 0, 1, 0, BLACK)
      // Both windings: a segment may run either way across the floor.
      this.mesh.addTri(i, i + 2, i + 1)
      this.mesh.addTri(i + 2, i + 3, i + 1)
      this.mesh.addTri(i, i + 1, i + 2)
      this.mesh.addTri(i + 2, i + 1, i + 3)
    }
    this.sceneObject = this.mesh.build(parent, "ShadowEdge", additiveMaterial)
    this.sceneObject.enabled = false
  }

  update(dt: number, state: DoseState, beamElapsed: number): void {
    if (state.beamOn) this.fade = 1
    else if (this.fade > 0) this.fade = Math.max(0, this.fade - dt / FADE_S)
    const shield = state.shields && state.shields.length > 0 ? state.shields[0] : null
    this.sceneObject.enabled = this.fade > 0 && shield !== null
    if (!this.sceneObject.enabled || !shield) {
      this.points = []
      return
    }
    const bloomR = state.beamOn ? beamElapsed * BLOOM_SPEED_CM_S : 1e9
    const full = shadowOutline(shield, EDGE_HALF_SIZE_CM)
    const farA = clip(full[1], full[0], bloomR)
    const farB = clip(full[2], full[3], bloomR)
    this.points = [farA, full[1], full[2], farB]
    const color: RGBA = [COLOR[0] * this.fade, COLOR[1] * this.fade, COLOR[2] * this.fade, 1]
    this.setSegment(0, farA, full[1], radius(full[1]) < bloomR ? color : BLACK)
    this.setSegment(1, full[1], full[2], Math.max(radius(full[1]), radius(full[2])) <= bloomR ? color : BLACK)
    this.setSegment(2, full[2], farB, radius(full[2]) < bloomR ? color : BLACK)
    this.mesh.commit()
  }

  private setSegment(n: number, p: FloorPoint, q: FloorPoint, c: RGBA): void {
    const dx = q.x - p.x
    const dz = q.z - p.z
    const len = Math.sqrt(dx * dx + dz * dz)
    const ox = len > 1e-6 ? (-dz / len) * HALF_WIDTH_CM : 0
    const oz = len > 1e-6 ? (dx / len) * HALF_WIDTH_CM : 0
    const corners = [[p.x - ox, p.z - oz], [p.x + ox, p.z + oz], [q.x - ox, q.z - oz], [q.x + ox, q.z + oz]]
    for (let v = 0; v < 4; v++) {
      this.mesh.setPosition(n * 4 + v, corners[v][0], this.y, corners[v][1])
      this.mesh.setColor(n * 4 + v, c)
    }
  }
}

/** Distance from the scatter source. */
function radius(p: FloorPoint): number {
  return Math.sqrt((p.x - ISO_X) * (p.x - ISO_X) + (p.z - ISO_Z) * (p.z - ISO_Z))
}

/** The ray from `near` to `far`, cut off at distance `maxR` from the source. */
function clip(near: FloorPoint, far: FloorPoint, maxR: number): FloorPoint {
  const a = radius(near)
  const b = radius(far)
  if (b <= maxR) return far
  const t = b > a ? Math.max(0, (maxR - a) / (b - a)) : 0
  return { x: near.x + (far.x - near.x) * t, z: near.z + (far.z - near.z) * t }
}
