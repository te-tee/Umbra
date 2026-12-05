/**
 * LEAF: r3a_gown_up_tips — the gown-up step and the Learn-only tooltips.
 * Start -> Prep: the rack is live, the coach says "Gown up first", no tooltips.
 * Tap apron, collar and badge on the rack (skip the glasses) -> Ready ends Prep.
 * Learn run: tooltips show. The debrief names the skipped glasses. Learn again
 * starts with Prep again, gear back on the rack, with the list; an Assess run
 * starts with Prep but no list, and shows no tooltips.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { gearLine } from "../Scripts/DebriefUI"
import { RACK_X, RACK_Z } from "../Scripts/GearRack"
import { getMain } from "./UmbraTestUtils"

@component
export class R3aGownUpScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const interactor = new DefaultLeafInteractor()
    const press = async (name: string) => {
      print(`[r3a] press ${name}`)
      const target = findInteractableByName(name, undefined, true)
      expect(target, `${name} interactable`).toBeTruthy()
      await interactor.trigger(target)
      await sleep(300)
    }
    // The rack stands ~72° to the left, out of the simulated hand's reach: turn the WORLD ROOT
    // (never the camera) about the user so the rack is straight ahead, and turn it back at the end.
    const rootT = main.worldRoot.getTransform()
    const pos0 = rootT.getLocalPosition()
    const rot0 = rootT.getLocalRotation()
    const faceRack = () => {
      const cam = main.cameraObject.getTransform()
      const user = cam.getWorldPosition()
      const fwd = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
      const u = main.userLocalPosition()
      const toRack = rootT.getWorldTransform().multiplyDirection(new vec3(RACK_X - u.x, 0, RACK_Z - u.z))
      const delta = quat.angleAxis(Math.atan2(fwd.x, fwd.z) - Math.atan2(toRack.x, toRack.z), vec3.up())
      const p = rootT.getWorldPosition()
      rootT.setWorldRotation(delta.multiply(rootT.getWorldRotation()))
      rootT.setWorldPosition(user.add(delta.multiplyVec3(p.sub(user))))
    }
    main.autoRun = false
    if (!main.started) main.startCase()
    else {
      main.resetSession()
      main.beginPrep()
    }
    try {
      print(`[r3a] started=${main.started} prep=${main.prep}`)
      await sleep(300)
      expect(main.prep, "Start -> Prep").toBe(true)
      expect(main.coachUI.titleText, "coach asks to gown up").toBe("Gown up first")
      expect(main.tips.visible, "no tooltips during Prep").toBe(false)

      faceRack()
      await sleep(200)
      await press("GearApron")
      await press("GearCollar")
      await press("GearBadge")
      print(`[r3a] worn: apron=${main.gear.apron} collar=${main.gear.collar} glasses=${main.gear.glasses} badge=${main.gear.badge}`)
      expect(main.gear.apron && main.gear.collar && main.gear.badge, "tapped items are worn").toBe(true)
      expect(main.gear.glasses, "glasses skipped").toBe(false)

      await press("GownReadyButton")
      expect(main.prep, "Ready ends Prep").toBe(false)
      rootT.setLocalRotation(rot0)
      rootT.setLocalPosition(pos0)
      await sleep(200)
      expect(main.coached, "first run is coached").toBe(true)
      expect(main.tips.visible, "tooltips on a Learn (coached) run").toBe(true)

      main.onPedal()
      await sleep(400)
      main.showDebrief()
      await sleep(300)
      print(`[r3a] debrief gear line: "${main.debrief.lastGearText}"`)
      expect(main.debrief.lastGearText, "skipped glasses reach the debrief").toBe(gearLine(main.gear))
      expect(main.debrief.lastGearText.indexOf("glasses") >= 0, "it names the glasses").toBe(true)
      expect(main.tips.visible, "no tooltips behind the debrief").toBe(false)

      await press("RetryButton") // Learn again
      expect(main.prep, "Learn again starts with Prep").toBe(true)
      expect(main.gear.apron || main.gear.collar || main.gear.badge, "gear back on the rack").toBe(false)
      expect(main.rack.listVisible, "Learn Prep lists what's left").toBe(true)

      main.retry("assess")
      await sleep(300)
      expect(main.prep, "Assess starts with Prep too").toBe(true)
      expect(main.rack.listVisible, "Assess Prep: no list, remember it yourself").toBe(false)
      main.gownUpDone()
      await sleep(200)
      expect(main.tips.visible, "no tooltips on an Assess run").toBe(false)
    } finally {
      rootT.setLocalRotation(rot0)
      rootT.setLocalPosition(pos0)
      main.resetSession()
    }
  }
}
