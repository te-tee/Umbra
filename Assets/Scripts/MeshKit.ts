/**
 * MeshKit.ts — tiny vertex-coloured mesh helper (MeshBuilder, CCW winding).
 * Layout: position(3) normal(3) color(4). Used by grey-box room, pedal, ring, floor field.
 * Must not: touch case state or dose maths.
 */

export type RGBA = [number, number, number, number]

const STRIDE = 10

export class ColorMesh {
  readonly builder: MeshBuilder
  private data: number[] = []
  private indices: number[] = []
  private count: number = 0

  constructor() {
    this.builder = new MeshBuilder([
      { name: "position", components: 3 },
      { name: "normal", components: 3, normalized: true },
      { name: "color", components: 4 },
    ])
    this.builder.topology = MeshTopology.Triangles
    this.builder.indexType = MeshIndexType.UInt16
  }

  get vertexCount(): number {
    return this.count
  }

  addVertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGBA): number {
    this.data.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], c[3])
    return this.count++
  }

  addTri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c)
  }

  /** Axis-aligned box centred at (cx,cy,cz) with half-extents; CCW verified per face. */
  addBox(cx: number, cy: number, cz: number, hw: number, hh: number, hd: number, c: RGBA): void {
    const x0 = cx - hw, x1 = cx + hw
    const y0 = cy - hh, y1 = cy + hh
    const z0 = cz - hd, z1 = cz + hd
    const face = (p: number[][], n: number[]) => {
      const i = this.count
      for (const v of p) this.addVertex(v[0], v[1], v[2], n[0], n[1], n[2], c)
      this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0])
    face([[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], [-1, 0, 0])
    face([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0])
    face([[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]], [0, -1, 0])
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1])
    face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1])
  }

  /** Create a SceneObject under `parent` rendering this mesh. Call once, after adding geometry. */
  build(parent: SceneObject, name: string, material: Material): SceneObject {
    const obj = global.scene.createSceneObject(name)
    obj.setParent(parent)
    this.builder.appendVerticesInterleaved(this.data)
    this.builder.appendIndices(this.indices)
    const rmv = obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = this.builder.getMesh()
    rmv.mainMaterial = material
    this.builder.updateMesh()
    return obj
  }

  /** Recolour one vertex (keeps position/normal). Call commit() after a batch. */
  setColor(i: number, c: RGBA): void {
    const o = i * STRIDE
    this.data[o + 6] = c[0]
    this.data[o + 7] = c[1]
    this.data[o + 8] = c[2]
    this.data[o + 9] = c[3]
    this.builder.setVertexInterleaved(i, this.data.slice(o, o + STRIDE))
  }

  setColorAll(c: RGBA): void {
    for (let i = 0; i < this.count; i++) this.setColor(i, c)
  }

  commit(): void {
    this.builder.updateMesh()
  }
}

export function lerpColor(a: RGBA, b: RGBA, t: number): RGBA {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]
}

/** Scatter palette (additive display: dark = invisible = safe). */
export const AMBER: RGBA = [1.0, 0.62, 0.12, 1]
export const MAGENTA: RGBA = [1.0, 0.12, 0.78, 1]
export const CYAN: RGBA = [0.2, 0.9, 1.0, 1]
export const GREY: RGBA = [0.55, 0.57, 0.6, 1]
export const DIM: RGBA = [0.3, 0.32, 0.35, 1]

/** level 0..1 -> scatter colour scaled by brightness (0 = black = transparent). */
export function scatterColor(level: number): RGBA {
  const c = lerpColor(AMBER, MAGENTA, level)
  const b = level <= 0 ? 0 : 0.25 + 0.75 * level
  return [c[0] * b, c[1] * b, c[2] * b, 1]
}
