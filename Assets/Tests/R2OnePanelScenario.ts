/**
 * LEAF: r2_one_panel_in_beam — while the beam is on, the travelling coach card is
 * the only panel (no intro/debrief/sources card) and its status rows show the
 * running step, the beam and your chip. Before Start and while the debrief is
 * open the coach card is hidden, so one panel is in view at a time.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { getMain } from "./UmbraTestUtils"

@component
export class R2OnePanelScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    const floating = () => [main.intro.card, main.debrief.card, main.sources.card].filter((c) => c.visible).length
    if (!main.started) {
      expect(main.intro.card.visible, "intro up before Start").toBe(true)
      expect(main.coachUI.visible, "no coach card behind the intro").toBe(false)
      main.startCase()
    } else main.resetSession()
    try {
      await sleep(200)
      expect(main.coachUI.visible, "coach card travels with you after Start").toBe(true)
      expect(main.coachUI.phaseIndex, "Prep before the first beam").toBe(0)

      main.onPedal()
      await sleep(300)
      expect(main.state.beamOn, "beam on").toBe(true)
      print(`[r2] beam: floating=${floating()} coach=${main.coachUI.visible} phase=${main.coachUI.phaseIndex} you="${main.coachUI.youText}"`)
      expect(floating(), "no floating card during the beam").toBe(0)
      expect(main.coachUI.visible, "coach card shows").toBe(true)
      expect(main.coachUI.phaseIndex, "stepper on Fluoro").toBe(1)
      expect(main.coachUI.youText.indexOf("You:") === 0, "your chip is shown").toBe(true)

      main.showDebrief()
      await sleep(300)
      expect(main.debrief.visible, "debrief shows").toBe(true)
      expect(main.coachUI.visible, "coach card steps aside for the debrief").toBe(false)
      expect(main.debrief.lastStats.length, "two ring stats").toBe(2)
    } finally {
      main.resetSession()
    }
  }
}
