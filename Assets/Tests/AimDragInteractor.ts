/**
 * Test-only interactor: closed-loop drag to a goal. LEAF's stock drag adds a
 * fixed vector to the ray start/end every drag update; with InteractionKit's
 * indirect z-stretch (distance neck -> ray start) the object's motion is then
 * amplified/skewed and lands far off target. Here each drag update moves the
 * ray start+end by gain x (goal - object position) in xz, so the real
 * InteractableManipulation drag converges on the goal whatever the stretch.
 */
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"

export class AimDragInteractor extends DefaultLeafInteractor {
  constructor() {
    super("AimDragInteractor")
  }

  /** Drag `target` for durationMs, steering its world xz toward goalWorld. */
  async aimDrag(target: Interactable, goalWorld: vec3, durationMs: number, gain: number = 0.15): Promise<void> {
    const t = target.getSceneObject().getTransform()
    const unsub = target.onDragUpdate.add(() => {
      const cur = t.getWorldPosition()
      const e = new vec3(goalWorld.x - cur.x, 0, goalWorld.z - cur.z)
      const step = e.uniformScale(gain)
      this.startPoint = this.startPoint.add(step)
      this.endPoint = this.endPoint.add(step)
    })
    try {
      await this.drag(target, vec3.zero(), durationMs)
    } finally {
      unsub()
    }
  }
}
