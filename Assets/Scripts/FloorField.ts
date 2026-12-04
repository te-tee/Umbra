/**
 * FloorField.ts — the signature surface: ONE floor mesh (33x33 vertex grid,
 * i.e. 32x32 cells) coloured from dose(). Additive blend, so safe floor = black =
 * nothing drawn. Refreshes ~10x/s (faster while blooming/fading).
 * Must not: own dose maths (calls Dose.ts) or case state.
 */
import { DoseState, ISO_X, ISO_Z, dose, doseLevel } from "./Dose"
import { ColorMesh, scatterColor } from "./MeshKit"

const CELLS = 32
const SIZE_CM = 440
const BLOOM_SPEED_CM_S = 600 // reaches ~3 m in 0.5 s
const BLOOM_EDGE_CM = 60
const FADE_S = 0.4
const STEADY_INTERVAL_S = 0.1
const ANIM_INTERVAL_S = 1 / 30

export class FloorField {
  readonly sceneObject: SceneObject
  private mesh: ColorMesh
  private xs: number[] = []
  private zs: number[] = []
  private sinceRefresh: number = 0
  private fade: number = 0 // 1 = fully shown, fades to 0 after beam stops
  private lastAngle: number = 0
  private lastMode: DoseState["mode"] = "fluoro"

  constructor(parent: SceneObject, additiveMaterial: Material, floorY: number) {
    this.mesh = new ColorMesh()
    const n = CELLS + 1
    const step = SIZE_CM / CELLS
    const black: [number, number, number, number] = [0, 0, 0, 1]
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = ISO_X - SIZE_CM / 2 + i * step
        const z = ISO_Z - SIZE_CM / 2 + j * step
        this.xs.push(x)
        this.zs.push(z)
        this.mesh.addVertex(x, floorY + 0.5, z, 0, 1, 0, black)
      }
    }
    // CCW seen from above (+Y): (v00, v01, v10), (v10, v01, v11) — verified by cross product.
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const v00 = j * n + i
        const v10 = v00 + 1
        const v01 = v00 + n
        const v11 = v01 + 1
        this.mesh.addTri(v00, v01, v10)
        this.mesh.addTri(v10, v01, v11)
      }
    }
    this.sceneObject = this.mesh.build(parent, "FloorField", additiveMaterial)
  }

  update(dt: number, state: DoseState, beamElapsed: number): void {
    if (state.beamOn) {
      this.fade = 1
      this.lastAngle = state.tubeAngleDeg
      this.lastMode = state.mode
    } else if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - dt / FADE_S)
    } else {
      return // nothing to draw, already cleared
    }
    const blooming = state.beamOn && beamElapsed * BLOOM_SPEED_CM_S < SIZE_CM
    const animating = blooming || !state.beamOn
    this.sinceRefresh += dt
    if (this.sinceRefresh < (animating ? ANIM_INTERVAL_S : STEADY_INTERVAL_S) && this.fade > 0) return
    this.sinceRefresh = 0

    // While fading, keep showing the last beam's field, dimmed.
    const shown: DoseState = { beamOn: true, mode: this.lastMode, tubeAngleDeg: this.lastAngle, shields: state.shields }
    const bloomR = state.beamOn ? beamElapsed * BLOOM_SPEED_CM_S : 1e9
    for (let k = 0; k < this.xs.length; k++) {
      const x = this.xs[k]
      const z = this.zs[k]
      let level = doseLevel(dose(x, z, shown)) * this.fade
      if (blooming) {
        const r = Math.sqrt((x - ISO_X) * (x - ISO_X) + (z - ISO_Z) * (z - ISO_Z))
        level *= Math.min(1, Math.max(0, (bloomR - r) / BLOOM_EDGE_CM))
      }
      this.mesh.setColor(k, scatterColor(level))
    }
    this.mesh.commit()
  }
}

