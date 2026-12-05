/**
 * LEAF: m5_intro_start_sources — preview interaction. The intro card gates the
 * pedal; Start opens the case; after the case, Sources opens the sources card
 * and Back returns to the debrief. The teaching-model label stays on throughout.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { getMain } from "./UmbraTestUtils"

@component
export class M5IntroSourcesScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const interactor = new DefaultLeafInteractor()
    const press = async (name: string) => {
      const target = findInteractableByName(name, undefined, true)
      expect(target, `${name} interactable`).toBeTruthy()
      await interactor.trigger(target)
      await sleep(400)
    }
    try {
      expect(main.intro.card.visible, "intro shows at start").toBe(true)
      expect(main.pedal.sceneObject.enabled, "pedal hidden behind the intro").toBe(false)
      expect(main.hud.teachingVisible, "label on the intro").toBe(true)
      main.onPedal()
      expect(main.state.beamOn, "no beam before Start").toBe(false)

      await press("StartButton")
      expect(main.intro.card.visible, "Start hides the intro").toBe(false)
      expect(main.pedal.sceneObject.enabled, "pedal offered after Start").toBe(true)
      expect(main.state.pedalReady, "pedal ready after Start").toBe(true)

      main.onPedal()
      await sleep(300)
      expect(main.hud.teachingVisible, "label during the beam").toBe(true)
      main.showDebrief()
      await sleep(400)
      expect(main.debrief.visible, "debrief shows").toBe(true)

      await press("SourcesButton")
      expect(main.sources.card.visible, "Sources opens the sources card").toBe(true)
      expect(main.debrief.visible, "debrief hidden behind sources").toBe(false)
      expect(main.hud.teachingVisible, "label on sources").toBe(true)

      await press("BackButton")
      expect(main.sources.card.visible, "Back closes sources").toBe(false)
      expect(main.debrief.visible, "Back returns to the debrief").toBe(true)

      await press("RetryButton")
      expect(main.debrief.visible, "Retry hides the debrief").toBe(false)
      expect(main.state.pedalReady, "pedal ready after Retry").toBe(true)
    } finally {
      main.resetSession()
    }
  }
}
