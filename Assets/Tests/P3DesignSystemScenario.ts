/**
 * LEAF: p3_design_system — Polish 3. Every panel (intro, coach + run notes, debrief +
 * notes, finish, sources) is one design system:
 *   1. every text size is a TYPE token (no off-scale sizes, nothing under 18);
 *   2. every card button is BTN_HH (4) high;
 *   3. every bottom-row button sits CARD_INSET (3) above its card's bottom edge.
 * Ends with the Finish card open so a screenshot can follow.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { findSceneObjectByName, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button"
import { BTN_HH, CARD_INSET, Card, TYPE_SIZES } from "../Scripts/CardUI"
import { getMain } from "./UmbraTestUtils"

const near = (a: number, b: number) => Math.abs(a - b) < 0.05

function texts(o: SceneObject, out: Text[]): Text[] {
  const t = o.getComponent("Component.Text") as Text
  if (t) out.push(t)
  for (let i = 0; i < o.getChildrenCount(); i++) texts(o.getChild(i), out)
  return out
}

@component
export class P3DesignSystemScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false

    // 1. Text sizes.
    const roots: [string, SceneObject][] = [
      ["intro", main.intro.card.root],
      ["coach", main.coachUI.root],
      ["debrief", main.debrief.card.root],
      ["finish", main.finish.card.root],
      ["sources", main.sources.card.root],
    ]
    let count = 0
    const bad: string[] = []
    for (const [name, root] of roots) {
      for (const t of texts(root, [])) {
        count++
        if (TYPE_SIZES.indexOf(t.size) < 0) bad.push(`${name}/${t.getSceneObject().name}=${t.size}`)
      }
    }
    print(`[p3] ${count} texts checked; off-scale: ${bad.length ? bad.join(", ") : "none"}`)
    expect(count > 30, "found the panel texts").toBe(true)
    expect(bad.length, "every text size is a TYPE token").toBe(0)

    // 2 + 3. Card buttons: height and bottom inset.
    const rows: [Card, string[]][] = [
      [main.intro.card, ["StartButton"]],
      [main.debrief.card, ["RetryButton", "AssessButton", "FinishButton"]],
      [main.finish.card, ["StartOverButton"]],
      [main.sources.card, ["BackButton"]],
    ]
    for (const [card, names] of rows) {
      for (const n of names) {
        const o = findSceneObjectByName(n)
        expect(o, n).toBeTruthy()
        const b = o.getComponent(Button.getTypeName()) as Button
        expect(b, `${n} UIKit Button`).toBeTruthy()
        const hh = b.size.y / 2
        const y = o.getTransform().getLocalPosition().y
        const inset = y - hh + card.halfH
        print(`[p3] ${n}: hh=${hh.toFixed(2)} hw=${(b.size.x / 2).toFixed(2)} bottomInset=${inset.toFixed(2)}`)
        expect(near(hh, BTN_HH), `${n} is ${BTN_HH} high`).toBe(true)
        expect(near(inset, CARD_INSET), `${n} sits ${CARD_INSET} above the card's bottom edge`).toBe(true)
      }
    }
    for (const n of ["StartButton", "StartOverButton", "BackButton"]) {
      const b = findSceneObjectByName(n).getComponent(Button.getTypeName()) as Button
      expect(near(b.size.x, (findSceneObjectByName("StartButton").getComponent(Button.getTypeName()) as Button).size.x), `${n} same width as Start`).toBe(true)
    }

    // Finish card open for the screenshot (the Sources card's look is covered by m5_intro_start_sources).
    if (!main.started) main.startCase()
    await sleep(300)
    main.finishSession()
    await sleep(400)
    expect(main.finish.card.visible, "finish open").toBe(true)
  }
}
