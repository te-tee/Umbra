/**
 * LEAF: toast_once — preview. During a beam, user close (<= 120 cm from ISO)
 * then steps back to >= 2x -> "2x distance ~ 1/4 dose" toast shows once; doing
 * it again after it hides does not re-show it.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { ISO_X, ISO_Z } from "../Scripts/Dose"
import { UmbraMain } from "../Scripts/UmbraMain"
import { fmt, getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

const NEAR = 80
const FAR = 200

async function closeThenBack(main: UmbraMain, tag: string): Promise<void> {
  const a = await placeUserAt(main, ISO_X, ISO_Z + NEAR)
  await sleep(200)
  const visNear = main.hud.toastVisible
  const b = await placeUserAt(main, ISO_X, ISO_Z + FAR)
  await sleep(300)
  const dn = Math.sqrt((a.x - ISO_X) ** 2 + (a.z - ISO_Z) ** 2)
  const df = Math.sqrt((b.x - ISO_X) ** 2 + (b.z - ISO_Z) ** 2)
  print(`[toast] ${tag}: beamOn=${main.state.beamOn} near=${fmt(dn, 1)} cm (toast ${visNear}) far=${fmt(df, 1)} cm -> toastVisible=${main.hud.toastVisible} toastShown=${main.toastShown}`)
}

@component
export class ToastOnceScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.startCase()
    const rootT = main.worldRoot.getTransform()
    const origin = rootT.getLocalPosition()
    try {
      expect(main.toastShown, "toast not shown at start").toBe(false)
      expect(main.hud.toastVisible).toBe(false)

      // No beam: stepping back does nothing.
      await closeThenBack(main, "no beam")
      expect(main.toastShown, "no toast without beam").toBe(false)

      main.onPedal()
      await sleep(200)
      expect(main.state.beamOn, "beam on").toBe(true)
      await closeThenBack(main, "beam 1")
      expect(main.hud.toastVisible, "toast visible").toBe(true)
      expect(main.toastShown, "toastShown").toBe(true)

      const t0 = getTime()
      const hid = await waitFor(() => !main.hud.toastVisible, 5000)
      print(`[toast] hid after ${fmt(getTime() - t0, 2)} s`)
      expect(hid, "toast hides").toBe(true)

      // Repeat during the next beam: must not re-show.
      await waitFor(() => main.state.pedalReady, 20000)
      main.onPedal()
      expect(await waitFor(() => main.state.beamOn, 5000), "beam 2 on (after the N3 LAO countdown)").toBe(true)
      await closeThenBack(main, "beam 2 repeat")
      expect(main.hud.toastVisible, "toast not re-shown").toBe(false)
      expect(main.toastShown).toBe(true)
    } finally {
      rootT.setLocalPosition(origin)
    }
  }
}
