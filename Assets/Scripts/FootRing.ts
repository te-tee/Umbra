/**
 * FootRing.ts — floor ring under the user's feet showing the RELATIVE dose
 * where they stand (colour + size). Dim and small when the beam is off.
 * Must not: own dose maths or move the camera.
 */
import { DoseState, dose, doseLevel } from "./Dose"
import { ColorMesh, DIM, RGBA, scatterColor } from "./MeshKit"

const SEGMENTS = 48
const R_IN = 18
const R_OUT = 26

export class FootRing {
  readonly sceneObject: SceneObject
  private mesh: ColorMesh
  private floorY: number
  private lastColor: RGBA = [-1, -1, -1, -1]
  /** Last relative dose under the feet (for later milestones / tests). */
  currentDose: number = 0

  constructor(parent: SceneObject, material: Material, floorY: number) {
    this.floorY = floorY
    this.mesh = new ColorMesh()
    for (let s = 0; s <= SEGMENTS; s++) {
      const a = (s / SEGMENTS) * Math.PI * 2
      const c = Math.cos(a), sn = Math.sin(a)
      this.mesh.addVertex(c * R_IN, 0, sn * R_IN, 0, 1, 0, DIM)
      this.mesh.addVertex(c * R_OUT, 0, sn * R_OUT, 0, 1, 0, DIM)
    }
    // CCW from above: (i0, i1, o0), (o0, i1, o1) — verified by cross product.
    for (let s = 0; s < SEGMENTS; s++) {
      const i0 = s * 2, o0 = i0 + 1, i1 = i0 + 2, o1 = i0 + 3
      this.mesh.addTri(i0, i1, o0)
      this.mesh.addTri(o0, i1, o1)
    }
    this.sceneObject = this.mesh.build(parent, "FootRing", material)
  }

  /** userLocal = user's head position in the world-root frame. */
  update(userLocal: vec3, state: DoseState): void {
    const t = this.sceneObject.getTransform()
    t.setLocalPosition(new vec3(userLocal.x, this.floorY + 1, userLocal.z))
    this.currentDose = dose(userLocal.x, userLocal.z, state)
    const level = doseLevel(this.currentDose)
    const color: RGBA = state.beamOn && level > 0 ? scatterColor(Math.max(level, 0.1)) : DIM
    const scale = state.beamOn ? 1 + 0.6 * level : 0.8
    t.setLocalScale(new vec3(scale, 1, scale))
    if (color[0] !== this.lastColor[0] || color[1] !== this.lastColor[1] || color[2] !== this.lastColor[2]) {
      this.mesh.setColorAll(color)
      this.mesh.commit()
      this.lastColor = color
    }
  }
}
