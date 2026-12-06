/**
 * FloorSpecks.ts — Polish 2: faint specks drifting up from the hot zones while the
 * beam is on (the scatter "made visible"). One additive mesh, a fixed pool of small
 * crossed quads (visible from any side); dead specks are black = invisible.
 * Spawns only where the field is hot (doseLevel >= SPAWN_MIN_LEVEL).
 * Must not: own dose maths (calls Dose.ts) or case state.
 */
import { DoseState, ISO_X, ISO_Z, dose, doseLevel } from "./Dose"
import { ColorMesh, RGBA, scatterColor } from "./MeshKit"

export const SPECK_COUNT = 40
export const SPAWN_MIN_LEVEL = 0.55
const SPAWN_PER_S = 22
const SPAWN_TRIES = 8
const AREA_CM = 360
const LIFE_MIN_S = 1.1
const LIFE_MAX_S = 1.9
const RISE_MIN = 22
const RISE_MAX = 38
const HALF = 1.4
const BRIGHT = 0.85
const INTERVAL_S = 1 / 30

interface Speck {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  level: number
  /** Floor level at spawn (for tests). */
  spawnLevel: number
}

export class FloorSpecks {
  readonly sceneObject: SceneObject
  private mesh: ColorMesh
  private specks: (Speck | null)[] = []
  private floorY: number
  private spawnDebt: number = 0
  private sinceRefresh: number = 0
  private dirty: boolean = false

  constructor(parent: SceneObject, additiveMaterial: Material, floorY: number) {
    this.floorY = floorY
    this.mesh = new ColorMesh()
    const black: RGBA = [0, 0, 0, 1]
    for (let s = 0; s < SPECK_COUNT; s++) {
      // Two crossed vertical quads (XY and ZY planes), 4 verts each; both windings so no culling gaps.
      for (let q = 0; q < 2; q++) {
        const b = this.mesh.vertexCount
        for (let v = 0; v < 4; v++) this.mesh.addVertex(0, floorY - 50, 0, 0, 1, 0, black)
        this.mesh.addTri(b, b + 1, b + 2)
        this.mesh.addTri(b, b + 2, b + 3)
        this.mesh.addTri(b, b + 2, b + 1)
        this.mesh.addTri(b, b + 3, b + 2)
      }
      this.specks.push(null)
    }
    this.sceneObject = this.mesh.build(parent, "FloorSpecks", additiveMaterial)
  }

  /** Live specks (tests). */
  get live(): Speck[] {
    return this.specks.filter((s): s is Speck => s !== null)
  }

  update(dt: number, state: DoseState): void {
    if (state.beamOn) {
      this.spawnDebt += dt * SPAWN_PER_S
      while (this.spawnDebt >= 1) {
        this.spawnDebt -= 1
        this.spawn(state)
      }
    } else {
      this.spawnDebt = 0
    }
    for (let i = 0; i < this.specks.length; i++) {
      const s = this.specks[i]
      if (!s) continue
      s.age += dt
      if (s.age >= s.life) {
        this.specks[i] = null
        this.dirty = true
        continue
      }
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.z += s.vz * dt
      this.dirty = true
    }
    this.sinceRefresh += dt
    if (!this.dirty || this.sinceRefresh < INTERVAL_S) return
    this.sinceRefresh = 0
    this.dirty = false
    for (let i = 0; i < this.specks.length; i++) this.draw(i)
    this.mesh.commit()
  }

  private spawn(state: DoseState): void {
    const slot = this.specks.indexOf(null)
    if (slot < 0) return
    for (let t = 0; t < SPAWN_TRIES; t++) {
      const x = ISO_X + (Math.random() - 0.5) * AREA_CM
      const z = ISO_Z + (Math.random() - 0.5) * AREA_CM
      const level = doseLevel(dose(x, z, state))
      // Hotter floor spawns more often.
      if (level < SPAWN_MIN_LEVEL || Math.random() > level) continue
      this.specks[slot] = {
        x,
        y: this.floorY + 2,
        z,
        vx: (Math.random() - 0.5) * 6,
        vy: RISE_MIN + Math.random() * (RISE_MAX - RISE_MIN),
        vz: (Math.random() - 0.5) * 6,
        age: 0,
        life: LIFE_MIN_S + Math.random() * (LIFE_MAX_S - LIFE_MIN_S),
        level,
        spawnLevel: level,
      }
      return
    }
  }

  private draw(i: number): void {
    const s = this.specks[i]
    const base = i * 8
    if (!s) {
      for (let v = 0; v < 8; v++) this.mesh.setColor(base + v, [0, 0, 0, 1])
      return
    }
    // Fade in fast, out slowly.
    const env = Math.min(1, s.age / 0.2) * Math.min(1, (s.life - s.age) / 0.6)
    const c = scatterColor(s.level)
    const k = env * BRIGHT
    const col: RGBA = [c[0] * k, c[1] * k, c[2] * k, 1]
    const h = HALF
    const quads = [
      [[s.x - h, s.y - h, s.z], [s.x + h, s.y - h, s.z], [s.x + h, s.y + h, s.z], [s.x - h, s.y + h, s.z]],
      [[s.x, s.y - h, s.z - h], [s.x, s.y - h, s.z + h], [s.x, s.y + h, s.z + h], [s.x, s.y + h, s.z - h]],
    ]
    for (let q = 0; q < 2; q++) {
      for (let v = 0; v < 4; v++) {
        const p = quads[q][v]
        const idx = base + q * 4 + v
        this.mesh.setPosition(idx, p[0], p[1], p[2])
        this.mesh.setColor(idx, col)
      }
    }
  }
}
