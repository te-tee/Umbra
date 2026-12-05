/**
 * IsodoseLines.ts — thin floor lines at 2x and 4x the reference dose rate.
 * Radii come from Dose.ts (isodoseRadius); shadow and safe ground stay empty.
 * Blooms and fades with the floor field. Additive, so hidden = black.
 * Must not: own dose maths or text (labels live in UmbraHudUI).
 */
import { DoseState, ISODOSE_LEVELS, ISO_X, ISO_Z, isodoseRadius } from "./Dose"
import { ColorMesh, RGBA } from "./MeshKit"

const SEGMENTS = 96
const HALF_WIDTH_CM = 0.9
const BLOOM_SPEED_CM_S = 600
const FADE_S = 0.4
const REFRESH_S = 0.1
const BLACK: RGBA = [0, 0, 0, 1]
const COLORS: RGBA[] = [
  [1.0, 0.9, 0.65, 1], // 2x: pale amber
  [1.0, 0.72, 0.95, 1], // 4x: pale magenta
]
/** Label spot: toward the nurse side, a little to the user's right. */
const LABEL_ANGLES = [(62 * Math.PI) / 180, (78 * Math.PI) / 180]

export class IsodoseLines {
  readonly sceneObject: SceneObject
  /** Number of segments currently lit, per level (for tests). */
  readonly litSegments: number[] = [0, 0]
  private mesh: ColorMesh
  private y: number
  private fade: number = 0
  private sinceRefresh: number = 1
  private last: DoseState = { beamOn: false, mode: "fluoro", tubeAngleDeg: 0 }
  private labels: (vec3 | null)[] = [null, null]

  constructor(parent: SceneObject, additiveMaterial: Material, floorY: number) {
    this.y = floorY + 1
    this.mesh = new ColorMesh()
    for (let n = 0; n < ISODOSE_LEVELS.length * SEGMENTS; n++) {
      const i = this.mesh.vertexCount
      for (let v = 0; v < 4; v++) this.mesh.addVertex(ISO_X, this.y, ISO_Z, 0, 1, 0, BLACK)
      // CCW seen from above (+Y): vertices are (a0 inner, a0 outer, a1 inner, a1 outer).
      this.mesh.addTri(i, i + 2, i + 1)
      this.mesh.addTri(i + 2, i + 3, i + 1)
    }
    this.sceneObject = this.mesh.build(parent, "IsodoseLines", additiveMaterial)
    this.sceneObject.enabled = false
  }

  /** Floor position for the "2x" / "4x" label, or null when that line is not there. */
  labelPoint(levelIndex: number): vec3 | null {
    return this.labels[levelIndex]
  }

  update(dt: number, state: DoseState, beamElapsed: number): void {
    if (state.beamOn) {
      this.fade = 1
      this.last = { beamOn: true, mode: state.mode, tubeAngleDeg: state.tubeAngleDeg, shields: state.shields }
    } else if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - dt / FADE_S)
    }
    this.sceneObject.enabled = this.fade > 0
    if (this.fade <= 0) {
      this.labels = [null, null]
      this.litSegments[0] = this.litSegments[1] = 0
      this.sinceRefresh = REFRESH_S
      return
    }
    const bloomR = state.beamOn ? beamElapsed * BLOOM_SPEED_CM_S : 1e9
    const animating = !state.beamOn || bloomR < 440
    this.sinceRefresh += dt
    if (!animating && this.sinceRefresh < REFRESH_S) return
    this.sinceRefresh = 0

    for (let l = 0; l < ISODOSE_LEVELS.length; l++) {
      const level = ISODOSE_LEVELS[l]
      const c = COLORS[l]
      const color: RGBA = [c[0] * this.fade, c[1] * this.fade, c[2] * this.fade, 1]
      let lit = 0
      let a0 = 0
      let r0 = isodoseRadius(a0, level, this.last)
      for (let s = 0; s < SEGMENTS; s++) {
        const a1 = ((s + 1) / SEGMENTS) * Math.PI * 2
        const r1 = isodoseRadius(a1, level, this.last)
        const base = (l * SEGMENTS + s) * 4
        const show = r0 !== null && r1 !== null && Math.max(r0, r1) <= bloomR
        if (show) {
          this.setEdge(base, a0, r0!, color)
          this.setEdge(base + 2, a1, r1!, color)
          lit++
        } else {
          for (let v = 0; v < 4; v++) this.mesh.setColor(base + v, BLACK)
        }
        a0 = a1
        r0 = r1
      }
      this.litSegments[l] = lit
      const r = state.beamOn ? isodoseRadius(LABEL_ANGLES[l], level, this.last) : null
      this.labels[l] =
        r !== null && r <= bloomR
          ? new vec3(ISO_X + Math.cos(LABEL_ANGLES[l]) * r, this.y + 6, ISO_Z + Math.sin(LABEL_ANGLES[l]) * r)
          : null
    }
    this.mesh.commit()
  }

  private setEdge(vertex: number, angle: number, r: number, c: RGBA): void {
    const cx = Math.cos(angle), cz = Math.sin(angle)
    for (let side = 0; side < 2; side++) {
      const rr = r + (side === 0 ? -HALF_WIDTH_CM : HALF_WIDTH_CM)
      this.mesh.setPosition(vertex + side, ISO_X + cx * rr, this.y, ISO_Z + cz * rr)
      this.mesh.setColor(vertex + side, c)
    }
  }
}
