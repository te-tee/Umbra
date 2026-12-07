/**
 * TrailView.ts — draws recorded runs as dots on the floor, coloured by the
 * dose stored in each sample (doseLevel -> scatterColor). Beam-off samples are
 * faint grey so the walked path still reads. The first try is dimmer and
 * smaller; the latest retry is full strength. Only first + latest are kept.
 * Must not: compute dose (samples already carry dose() values) or move the camera.
 */
import { TrailSample } from "./Debrief"
import { doseLevel } from "./Dose"
import { ColorMesh, RGBA, scatterColor } from "./MeshKit"

const PATH_GREY: RGBA = [0.22, 0.24, 0.27, 1]
const FIRST_DIM = 0.45
const FIRST_HALF = 2.5 // cm
const LATEST_HALF = 4

export class TrailView {
  private root: SceneObject
  private material: Material
  private floorY: number
  private trails: SceneObject[] = []

  constructor(parent: SceneObject, additiveMaterial: Material, floorY: number) {
    this.root = global.scene.createSceneObject("Trails")
    this.root.setParent(parent)
    this.material = additiveMaterial
    this.floorY = floorY
    this.root.enabled = false
  }

  /** Number of trail meshes currently shown (for tests). */
  get visibleCount(): number {
    if (!this.root.enabled) return 0
    return this.trails.filter((t) => t.enabled).length
  }

  /** Rebuild from all runs: first try + latest (if more than one run). */
  show(runs: TrailSample[][]): void {
    this.clear()
    if (runs.length === 0) return
    const many = runs.length > 1
    this.trails.push(this.build(runs[0], many ? FIRST_DIM : 1, many ? FIRST_HALF : LATEST_HALF, "TrailFirst", 2))
    if (many) this.trails.push(this.build(runs[runs.length - 1], 1, LATEST_HALF, "TrailLatest", 2.5))
    this.root.enabled = true
  }

  /** R4 replay: one full-strength trail of `samples` up to (not including) index `upTo`. */
  showProgress(samples: TrailSample[], upTo: number): void {
    this.clear()
    if (upTo < 1) return
    this.trails.push(this.build(samples.slice(0, upTo), 1, LATEST_HALF, "TrailReplay", 2.5))
    this.root.enabled = true
  }

  hide(): void {
    this.root.enabled = false
  }

  clear(): void {
    for (const t of this.trails) t.destroy()
    this.trails = []
    this.root.enabled = false
  }

  private build(samples: TrailSample[], dim: number, half: number, name: string, lift: number): SceneObject {
    // Merge samples closer than one dot: overlapping additive dots would sum to white.
    // A merged dot keeps the hottest level seen there.
    const dots: { x: number; z: number; level: number; on: boolean }[] = []
    for (const s of samples) {
      const level = s.beamOn ? doseLevel(s.dose) : 0
      const last = dots.length > 0 ? dots[dots.length - 1] : null
      if (last && Math.abs(s.x - last.x) < 2 * half && Math.abs(s.z - last.z) < 2 * half) {
        if (s.beamOn && level >= last.level) {
          last.level = level
          last.on = true
        }
        continue
      }
      dots.push({ x: s.x, z: s.z, level, on: s.beamOn })
    }
    const mesh = new ColorMesh()
    const y = this.floorY + lift
    for (const s of dots) {
      const level = s.level
      const base = s.on && level > 0 ? scatterColor(Math.max(level, 0.1)) : PATH_GREY
      const c: RGBA = [base[0] * dim, base[1] * dim, base[2] * dim, 1]
      const i = mesh.addVertex(s.x - half, y, s.z - half, 0, 1, 0, c)
      mesh.addVertex(s.x - half, y, s.z + half, 0, 1, 0, c)
      mesh.addVertex(s.x + half, y, s.z + half, 0, 1, 0, c)
      mesh.addVertex(s.x + half, y, s.z - half, 0, 1, 0, c)
      // CCW seen from above (+y): (-,-) -> (-,+) -> (+,+)
      mesh.addTri(i, i + 1, i + 2)
      mesh.addTri(i, i + 2, i + 3)
    }
    return mesh.build(this.root, name, this.material)
  }
}
