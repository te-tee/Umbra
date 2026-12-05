/**
 * LEAF: m6_shadow_edge — the edge sits on the shadow's border (inside shadowed,
 * outside not), shows only while the beam is on and follows the shield.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { nextFrame, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { FloorPoint, ShieldSegment, inShadow } from "../Scripts/Dose"
import { getMain, waitFor } from "./UmbraTestUtils"

const OFFSET_CM = 2

/** For points along each of the 3 edges, a step toward the wedge is shadowed and a step away is not. */
function checkBorder(p: FloorPoint[], shields: ShieldSegment[]): number {
  const cx = (p[0].x + p[1].x + p[2].x + p[3].x) / 4
  const cz = (p[0].z + p[1].z + p[2].z + p[3].z) / 4
  let checked = 0
  for (let e = 0; e < 3; e++) {
    const a = p[e]
    const b = p[e + 1]
    const len = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.z - a.z) * (b.z - a.z))
    let nx = -(b.z - a.z) / len
    let nz = (b.x - a.x) / len
    if (nx * (cx - a.x) + nz * (cz - a.z) < 0) {
      nx = -nx
      nz = -nz
    }
    for (const t of [0.2, 0.5, 0.8]) {
      const x = a.x + (b.x - a.x) * t
      const z = a.z + (b.z - a.z) * t
      expect(inShadow(x + nx * OFFSET_CM, z + nz * OFFSET_CM, shields), `edge ${e} at ${t}: inside is shadowed`).toBe(true)
      expect(inShadow(x - nx * OFFSET_CM, z - nz * OFFSET_CM, shields), `edge ${e} at ${t}: outside is not`).toBe(false)
      checked++
    }
  }
  return checked
}

@component
export class M6ShadowEdgeScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const shieldT = main.shield.sceneObject.getTransform()
    const parked = shieldT.getLocalPosition()
    try {
      main.startCase()
      expect(main.shadowEdge.sceneObject.enabled, "no edge before the beam").toBe(false)
      main.onPedal()
      await sleep(1500)
      expect(main.shadowEdge.sceneObject.enabled, "edge shown during the beam").toBe(true)
      const before = main.shadowEdge.points
      print(`[edge] parked: checked ${checkBorder(before, main.state.shields!)} points`)

      shieldT.setLocalPosition(new vec3(-15, parked.y, -90))
      for (let i = 0; i < 3; i++) await nextFrame()
      const after = main.shadowEdge.points
      expect(Math.abs(after[1].x - before[1].x) > 20, "edge follows the shield").toBe(true)
      print(`[edge] moved: checked ${checkBorder(after, main.state.shields!)} points`)

      expect(await waitFor(() => !main.state.beamOn, 20000), "beam ends").toBe(true)
      await sleep(800)
      expect(main.shadowEdge.sceneObject.enabled, "edge hidden with the beam off").toBe(false)
    } finally {
      shieldT.setLocalPosition(parked)
      main.resetSession()
    }
  }
}
