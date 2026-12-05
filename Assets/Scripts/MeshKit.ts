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

  /** Move one vertex (keeps normal/colour). Call commit() after a batch. */
  setPosition(i: number, x: number, y: number, z: number): void {
    const o = i * STRIDE
    this.data[o] = x
    this.data[o + 1] = y
    this.data[o + 2] = z
    this.builder.setVertexInterleaved(i, this.data.slice(o, o + STRIDE))
  }

  /** Rounded rectangle in the XY plane at depth z, facing +z. */
  addRoundedRect(cx: number, cy: number, z: number, hw: number, hh: number, radius: number, c: RGBA): void {
    const centre = this.addVertex(cx, cy, z, 0, 0, 1, c)
    const rim = roundedOutline(hw, hh, radius).map((p) => this.addVertex(cx + p[0], cy + p[1], z, 0, 0, 1, c))
    for (let k = 0; k < rim.length; k++) this.addTri(centre, rim[k], rim[(k + 1) % rim.length])
  }

  /** Rounded outline (a border `width` cm wide, growing outward). */
  addRoundedBorder(cx: number, cy: number, z: number, hw: number, hh: number, radius: number, width: number, c: RGBA): void {
    const inner = roundedOutline(hw, hh, radius)
    const outer = roundedOutline(hw + width, hh + width, radius + width)
    const first = this.count
    for (let k = 0; k < inner.length; k++) {
      this.addVertex(cx + inner[k][0], cy + inner[k][1], z, 0, 0, 1, c)
      this.addVertex(cx + outer[k][0], cy + outer[k][1], z, 0, 0, 1, c)
    }
    for (let k = 0; k < inner.length; k++) {
      const a = first + k * 2
      const b = first + ((k + 1) % inner.length) * 2
      this.addTri(a, a + 1, b + 1)
      this.addTri(a, b + 1, b)
    }
  }

  /** Smooth ellipsoid centred at (cx,cy,cz) with radii (rx,ry,rz). */
  addEllipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: RGBA): void {
    const lat = 8, lon = 14
    const first = this.count
    for (let j = 0; j <= lat; j++) {
      const t = (j / lat) * Math.PI
      for (let i = 0; i <= lon; i++) {
        const p = (i / lon) * Math.PI * 2
        const nx = Math.sin(t) * Math.cos(p), ny = Math.cos(t), nz = Math.sin(t) * Math.sin(p)
        this.addVertex(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx, ny, nz, shade(c, nx, ny, nz))
      }
    }
    for (let j = 0; j < lat; j++) {
      for (let i = 0; i < lon; i++) {
        const a = first + j * (lon + 1) + i
        const b = a + lon + 1
        this.addTri(a, a + 1, b)
        this.addTri(a + 1, b + 1, b)
      }
    }
  }

  /** Rounded limb: tapered tube from a (radius ra) to b (radius rb) with ball ends. */
  addLimb(a: vec3, b: vec3, ra: number, rb: number, c: RGBA): void {
    const sides = 12
    const d = b.sub(a).normalize()
    const side = Math.abs(d.y) < 0.9 ? vec3.up() : vec3.right()
    const u = side.cross(d).normalize()
    const v = d.cross(u)
    const first = this.count
    for (const end of [[a, ra], [b, rb]] as [vec3, number][]) {
      for (let i = 0; i <= sides; i++) {
        const t = (i / sides) * Math.PI * 2
        const n = u.uniformScale(Math.cos(t)).add(v.uniformScale(Math.sin(t)))
        const p = end[0].add(n.uniformScale(end[1]))
        this.addVertex(p.x, p.y, p.z, n.x, n.y, n.z, shade(c, n.x, n.y, n.z))
      }
    }
    for (let i = 0; i < sides; i++) {
      const p = first + i
      const q = p + sides + 1
      this.addTri(p, p + 1, q)
      this.addTri(p + 1, q + 1, q)
    }
    this.addEllipsoid(a.x, a.y, a.z, ra, ra, ra, c)
    this.addEllipsoid(b.x, b.y, b.z, rb, rb, rb, c)
  }

  setColorAll(c: RGBA): void {
    for (let i = 0; i < this.count; i++) this.setColor(i, c)
  }

  commit(): void {
    this.builder.updateMesh()
  }
}

/** CCW outline of a rounded rectangle centred on the origin. */
function roundedOutline(hw: number, hh: number, radius: number): number[][] {
  const steps = 6
  const corners = [
    [hw - radius, hh - radius, 0],
    [-hw + radius, hh - radius, 90],
    [-hw + radius, -hh + radius, 180],
    [hw - radius, -hh + radius, 270],
  ]
  const out: number[][] = []
  for (const c of corners) {
    for (let s = 0; s <= steps; s++) {
      const a = ((c[2] + (90 * s) / steps) * Math.PI) / 180
      out.push([c[0] + Math.cos(a) * radius, c[1] + Math.sin(a) * radius])
    }
  }
  return out
}

/** Baked soft light from above and the user's side (the vertex material is flat). */
function shade(c: RGBA, nx: number, ny: number, nz: number): RGBA {
  const k = 0.55 + 0.45 * Math.max(0, 0.25 * nx + 0.8 * ny + 0.55 * nz)
  return [c[0] * k, c[1] * k, c[2] * k, c[3]]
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
