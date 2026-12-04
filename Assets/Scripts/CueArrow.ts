/**
 * CueArrow.ts — small white arrow near the edge of view pointing at a target
 * (the C-arm) when it is outside the narrow Specs view. Hidden otherwise.
 * Must not: move the camera.
 */
import { ColorMesh, RGBA } from "./MeshKit"

const WHITE: RGBA = [0.95, 0.95, 0.95, 1]
const DIST_CM = 60
const EDGE_OFFSET_CM = 13
const IN_VIEW_COS = Math.cos((14 * Math.PI) / 180) // ~half of the 32° Specs width

export class CueArrow {
  readonly sceneObject: SceneObject
  showing: boolean = false

  constructor(parent: SceneObject, material: Material) {
    const m = new ColorMesh()
    // Triangle in the XY plane, tip along +X, front face +Z (toward the camera).
    m.addVertex(5, 0, 0, 0, 0, 1, WHITE)
    m.addVertex(-3, 3.5, 0, 0, 0, 1, WHITE)
    m.addVertex(-3, -3.5, 0, 0, 0, 1, WHITE)
    m.addTri(0, 1, 2)
    this.sceneObject = m.build(parent, "CueArrow", material)
    this.sceneObject.enabled = false
  }

  /** Call every frame while the cue is wanted; pass active=false to hide. */
  update(active: boolean, camera: SceneObject, targetWorld: vec3): void {
    if (!active) {
      this.setShowing(false)
      return
    }
    const ct = camera.getTransform()
    const camPos = ct.getWorldPosition()
    const rot = ct.getWorldRotation()
    const fwd = rot.multiplyVec3(new vec3(0, 0, -1))
    const right = rot.multiplyVec3(new vec3(1, 0, 0))
    const up = rot.multiplyVec3(new vec3(0, 1, 0))
    const toT = targetWorld.sub(camPos).normalize()
    if (toT.dot(fwd) > IN_VIEW_COS) {
      this.setShowing(false)
      return
    }
    let sx = toT.dot(right)
    let sy = toT.dot(up)
    const len = Math.sqrt(sx * sx + sy * sy) || 1
    sx /= len
    sy /= len
    const pos = camPos.add(fwd.uniformScale(DIST_CM)).add(right.uniformScale(sx * EDGE_OFFSET_CM)).add(up.uniformScale(sy * EDGE_OFFSET_CM))
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(rot.multiply(quat.angleAxis(Math.atan2(sy, sx), new vec3(0, 0, 1))))
    this.setShowing(true)
  }

  private setShowing(on: boolean): void {
    if (on === this.showing) return
    this.showing = on
    this.sceneObject.enabled = on
  }
}
