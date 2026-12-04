/**
 * Pedal.ts — big pinchable "Next" button standing in for the cardiologist's
 * foot pedal. Cyan = ready; grey and not pressable while the beam runs.
 * Must not: start the beam itself (main decides via onPress).
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import { CYAN, ColorMesh, DIM, GREY } from "./MeshKit"

const BUTTON_HALF = 14 // 28 cm wide — big target
const BUTTON_HALF_H = 3

export class Pedal {
  readonly sceneObject: SceneObject
  readonly interactable: Interactable
  private button: ColorMesh
  private ready: boolean = true

  constructor(parent: SceneObject, material: Material, pos: vec3, onPress: () => void) {
    const root = global.scene.createSceneObject("Pedal")
    root.setParent(parent)
    root.getTransform().setLocalPosition(pos)
    this.sceneObject = root

    const stand = new ColorMesh()
    const standH = 95 - BUTTON_HALF_H // button top sits ~95 cm above the floor
    stand.addBox(0, -standH / 2 - BUTTON_HALF_H, 0, 2.5, standH / 2, 2.5, DIM)
    stand.build(root, "PedalStand", material)

    this.button = new ColorMesh()
    this.button.addBox(0, 0, 0, BUTTON_HALF, BUTTON_HALF_H, BUTTON_HALF, CYAN)
    const buttonObj = this.button.build(root, "PedalButton", material)

    const collider = buttonObj.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(BUTTON_HALF * 2 + 6, 20, BUTTON_HALF * 2 + 6)
    collider.shape = shape
    this.interactable = buttonObj.createComponent(Interactable.getTypeName()) as Interactable
    this.onPressCb = onPress
  }

  private onPressCb: () => void

  /** Subscribe from OnStartEvent (IK init-order rule). */
  bind(): void {
    this.interactable.onTriggerStart.add(() => {
      if (this.ready) this.onPressCb()
    })
  }

  get isReady(): boolean {
    return this.ready
  }

  setReady(ready: boolean): void {
    if (ready === this.ready) return
    this.ready = ready
    this.button.setColorAll(ready ? CYAN : GREY)
    this.button.commit()
  }
}
