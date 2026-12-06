/**
 * EdgeWarning.ts — N3 red edge pulse around the view: the beam fired while you held
 * the hand or stood unshielded at the patient. Head-locked frame (child of the
 * camera), additive: black inner edge = invisible, red outer edge, so the centre of
 * view stays clear. Shows in Learn and Assess (in Assess it is the only warning).
 * Must not: decide when to fire (UmbraMain does) or show text.
 */
import { ColorMesh, RGBA } from "./MeshKit"

/** Seconds one warning lasts; it pulses PULSES times. */
export const EDGE_WARN_S = 1.6
const PULSES = 2
const RED: RGBA = [1, 0.1, 0.12, 1]
const BLACK: RGBA = [0, 0, 0, 1]
/** Frame in camera space (cm): far enough to sit past the near plane, big enough to cover the Specs view edge. */
const DIST = 40
const OUT_HW = 22
const OUT_HH = 16
const IN_HW = 11
const IN_HH = 7
const ORDER = 200

export class EdgeWarning {
  readonly sceneObject: SceneObject
  private mesh: ColorMesh
  private left: number = 0
  /** Times fired since the last reset (for tests). */
  fired: number = 0

  constructor(camera: SceneObject, additive: Material) {
    this.mesh = new ColorMesh()
    const outer: [number, number][] = [[-OUT_HW, -OUT_HH], [OUT_HW, -OUT_HH], [OUT_HW, OUT_HH], [-OUT_HW, OUT_HH]]
    const inner: [number, number][] = [[-IN_HW, -IN_HH], [IN_HW, -IN_HH], [IN_HW, IN_HH], [-IN_HW, IN_HH]]
    // Even vertices = outer (red), odd = inner (black).
    for (let i = 0; i < 4; i++) {
      this.mesh.addVertex(outer[i][0], outer[i][1], -DIST, 0, 0, 1, BLACK)
      this.mesh.addVertex(inner[i][0], inner[i][1], -DIST, 0, 0, 1, BLACK)
    }
    for (let i = 0; i < 4; i++) {
      const o0 = i * 2, i0 = o0 + 1, o1 = ((i + 1) % 4) * 2, i1 = o1 + 1
      // Both windings: visible whatever the material's cull mode.
      for (const [a, b, c] of [[o0, o1, i1], [o0, i1, i0]]) {
        this.mesh.addTri(a, b, c)
        this.mesh.addTri(a, c, b)
      }
    }
    this.sceneObject = this.mesh.build(camera, "EdgeWarning", additive)
    const v = this.sceneObject.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    if (v) v.renderOrder = ORDER
    this.sceneObject.enabled = false
  }

  get visible(): boolean {
    return this.left > 0
  }

  /** Start (or restart) one warning. */
  fire(): void {
    this.left = EDGE_WARN_S
    this.fired++
    this.sceneObject.enabled = true
  }

  reset(): void {
    this.left = 0
    this.fired = 0
    this.sceneObject.enabled = false
  }

  update(dt: number): void {
    if (this.left <= 0) return
    this.left = Math.max(0, this.left - dt)
    if (this.left === 0) {
      this.sceneObject.enabled = false
      return
    }
    // PULSES soft beats over the warning: 0 -> 1 -> 0 each.
    const t = 1 - this.left / EDGE_WARN_S
    const k = Math.pow(Math.sin(t * PULSES * Math.PI), 2)
    const c: RGBA = [RED[0] * k, RED[1] * k, RED[2] * k, 1]
    for (let i = 0; i < 4; i++) this.mesh.setColor(i * 2, c)
    this.mesh.commit()
  }
}
