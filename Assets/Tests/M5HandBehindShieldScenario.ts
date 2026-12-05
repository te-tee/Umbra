/**
 * LEAF: m5_hand_behind_shield — with the rolling shield between the source and
 * the hand spot, the nurse is in its shadow AND the line from their eyes to the
 * patient's hand still hits the hand first (clear window, nothing grabbable in
 * the way), so it can be taken without leaving the shadow.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { nextFrame, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { inShadow } from "../Scripts/Dose"
import { UmbraMain } from "../Scripts/UmbraMain"
import { getMain, placeUserAt } from "./UmbraTestUtils"

function firstHit(from: vec3, to: vec3): Promise<string> {
  return new Promise((resolve) => {
    Physics.createGlobalProbe().rayCast(from, to, (hit) => resolve(hit ? hit.collider.getSceneObject().name : "nothing"))
  })
}

@component
export class M5HandBehindShieldScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main: UmbraMain = getMain()
    main.autoRun = false
    main.startCase()
    const hand = main.hand
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    const shieldT = main.shield.sceneObject.getTransform()
    const parked = shieldT.getLocalPosition()
    try {
      hand.activate()
      for (const shieldZ of [-90, -100, -110]) {
        shieldT.setLocalPosition(new vec3(-15, parked.y, shieldZ))
        for (const dx of [-15, 0, 15]) {
          const u = await placeUserAt(main, hand.spotX + dx, hand.spotZ)
          for (let i = 0; i < 3; i++) await nextFrame()
          const eye = rootT.getWorldTransform().multiplyPoint(u)
          const target = hand.handObject.getTransform().getWorldPosition()
          const hit = await firstHit(eye, target)
          const shadow = inShadow(u.x, u.z, main.state.shields)
          print(`[window] shield z=${shieldZ} user dx=${dx}: shadow=${shadow} first hit=${hit}`)
          expect(shadow, "nurse stands in the shield's shadow").toBe(true)
          expect(hit, "pinch ray reaches the hand through the window").toBe("PatientHand")
        }
      }
    } finally {
      shieldT.setLocalPosition(parked)
      rootT.setLocalPosition(origin)
      main.resetSession()
    }
  }
}
