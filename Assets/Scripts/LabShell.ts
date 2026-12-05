/**
 * LabShell.ts — the cath-lab room itself (R1 follow-up): floor, walls with a
 * hygienic lower band, ceiling with light panels, control-room window, lead
 * door with an "X-ray in use" lamp, and lead aprons on a wall rack.
 * Shown only in Lens Studio (preview + video), because on Spectacles the nurse
 * stands in the real lab and a bright virtual wall would glow over it
 * (additive display). Scenery only; everything in cm, world-root frame.
 * Must not: compute dose.
 */
import { ColorMesh, RGBA } from "./MeshKit"

const FLOOR: RGBA = [0.4, 0.44, 0.48, 1] // mid-grey vinyl: the additive field still reads on it
const FLOOR_SEAM: RGBA = [0.47, 0.51, 0.55, 1]
const WALL: RGBA = [0.86, 0.88, 0.9, 1]
const BAND: RGBA = [0.64, 0.74, 0.76, 1] // wipe-clean lower panels
const SKIRT: RGBA = [0.36, 0.4, 0.44, 1]
const CEILING: RGBA = [0.8, 0.82, 0.84, 1]
const LIGHT: RGBA = [1, 1, 0.97, 1]
const FRAME: RGBA = [0.55, 0.6, 0.64, 1]
const GLASS: RGBA = [0.14, 0.2, 0.26, 1] // control-room window (dim on additive)
const DOOR: RGBA = [0.7, 0.74, 0.78, 1]
const LAMP_OFF: RGBA = [0.35, 0.12, 0.12, 1]
const LAMP_ON: RGBA = [1, 0.18, 0.15, 1]
const APRONS: RGBA[] = [
  [0.3, 0.68, 0.66, 1],
  [0.28, 0.42, 0.75, 1],
  [0.55, 0.4, 0.72, 1],
]

/** Room extents (world-root frame, cm). The user starts at x = z = 0 facing -z. */
/** ~15 x 14 m: room to back off ~6.5 m behind the start point and walk around the table without leaving the walls. */
export const LAB = { x0: -760, x1: 740, z0: -720, z1: 680, height: 320 }

export class LabShell {
  readonly sceneObject: SceneObject
  private lampOn: SceneObject
  private lampOff: SceneObject
  /** Where the "X-RAY IN USE" sign text goes (above the door, facing into the room). */
  readonly signPos: vec3
  readonly signYawDeg: number = -90

  constructor(parent: SceneObject, material: Material, floorY: number) {
    const root = global.scene.createSceneObject("LabShell")
    root.setParent(parent)
    this.sceneObject = root
    const f = floorY
    const { x0, x1, z0, z1, height } = LAB
    const top = f + height
    const cx = (x0 + x1) / 2
    const cz = (z0 + z1) / 2
    const hx = (x1 - x0) / 2
    const hz = (z1 - z0) / 2
    const m = new ColorMesh()

    // Floor just under the field plane, with faint seams every 1.2 m.
    m.addBox(cx, f - 1.5, cz, hx, 1, hz, FLOOR)
    for (let x = x0 + 120; x < x1; x += 120) m.addBox(x, f - 0.45, cz, 0.6, 0.05, hz, FLOOR_SEAM)

    // Four walls: lower band to 110 cm, white above, dark skirting.
    const wall = (wx: number, wz: number, halfX: number, halfZ: number) => {
      m.addBox(wx, f + 5, wz, halfX, 5, halfZ, SKIRT)
      m.addBox(wx, f + 57.5, wz, halfX, 47.5, halfZ, BAND)
      m.addBox(wx, f + 110 + (height - 110) / 2, wz, halfX, (height - 110) / 2, halfZ, WALL)
    }
    wall(cx, z0, hx, 2) // back (behind the doctor)
    wall(cx, z1, hx, 2) // front (behind the nurse)
    wall(x0, cz, 2, hz) // head end (control room)
    wall(x1, cz, 2, hz) // foot end (door)

    // Ceiling with a grid of light panels every ~2.4 m.
    m.addBox(cx, top + 1, cz, hx, 1, hz, CEILING)
    for (let lx = x0 + 160; lx < x1 - 100; lx += 240) for (let lz = z0 + 160; lz < z1 - 100; lz += 240) m.addBox(lx, top - 0.3, lz, 55, 0.3, 30, LIGHT)

    // Control-room window in the head-end wall.
    const wz0 = -390, wz1 = -110, wy0 = f + 105, wy1 = f + 215
    m.addBox(x0 + 2.5, (wy0 + wy1) / 2, (wz0 + wz1) / 2, 0.6, (wy1 - wy0) / 2, (wz1 - wz0) / 2, GLASS)
    for (const y of [wy0, wy1]) m.addBox(x0 + 3, y, (wz0 + wz1) / 2, 1.5, 2.5, (wz1 - wz0) / 2 + 2.5, FRAME)
    for (const z of [wz0, (wz0 + wz1) / 2, wz1]) m.addBox(x0 + 3, (wy0 + wy1) / 2, z, 1.5, (wy1 - wy0) / 2, 2.5, FRAME)

    // Lead door in the foot-end wall, with a vertical handle.
    const dz0 = -60, dz1 = 80
    m.addBox(x1 - 3, f + 110, (dz0 + dz1) / 2, 1.5, 110, (dz1 - dz0) / 2, DOOR)
    m.addBox(x1 - 5, f + 110, dz0 + 12, 1.5, 30, 1.5, FRAME)

    // Lead aprons on a rack, back wall right of the monitors (a cath-lab staple; also what the nurse lacks).
    m.addBox(240, f + 165, z0 + 6, 70, 1.5, 3, FRAME)
    APRONS.forEach((c, i) => {
      const ax = 190 + i * 50
      m.addBox(ax, f + 160, z0 + 7, 1, 6, 1, FRAME) // hook
      m.addBox(ax, f + 115, z0 + 8, 19, 42, 2.5, c) // apron body
      m.addBox(ax, f + 152, z0 + 8, 9, 5, 2.5, c) // neck
    })
    m.build(root, "LabRoom", material)

    // "X-ray in use" lamp above the door: two meshes, one shown at a time.
    this.signPos = new vec3(x1 - 6, f + 238, (dz0 + dz1) / 2)
    const lamp = (name: string, c: RGBA) => {
      const lm = new ColorMesh()
      lm.addBox(x1 - 4, f + 238, (dz0 + dz1) / 2, 2, 11, 38, c)
      return lm.build(root, name, material)
    }
    this.lampOff = lamp("XrayLampOff", LAMP_OFF)
    this.lampOn = lamp("XrayLampOn", LAMP_ON)
    this.lampOn.enabled = false
  }

  /** Light the "X-ray in use" lamp while the beam is on. */
  setXray(on: boolean): void {
    if (this.lampOn.enabled === on) return
    this.lampOn.enabled = on
    this.lampOff.enabled = !on
  }

  get xrayLit(): boolean {
    return this.lampOn.enabled
  }
}
