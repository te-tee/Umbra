/**
 * LEAF: p1_debrief_layout — Polish 1. Debrief: Learn again · Assess · Finish are the
 * same size with equal gaps and the same inset from the card's left, right and bottom
 * edges; Sources is a small chip in the top-right corner (same inset). Notes strip:
 * both buttons the same size, inset equally from the strip's rounded ends.
 * Leaves the debrief open (a comforted run) so a screenshot can follow.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { findSceneObjectByName, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button"
import { SAMPLE_DT, sampleAt } from "../Scripts/Debrief"
import { DoseState } from "../Scripts/Dose"
import { getMain } from "./UmbraTestUtils"

const CARD_HW = 34
const CARD_HH = 30
const STRIP_HW = 34

/** Local centre (x, y) and half-size of a CardButton's object (UIKit Button size). */
function box(name: string): { x: number; y: number; hw: number; hh: number } {
  const o = findSceneObjectByName(name)
  expect(o, name).toBeTruthy()
  const p = o.getTransform().getLocalPosition()
  const b = o.getComponent(Button.getTypeName()) as Button
  expect(b, `${name} UIKit Button`).toBeTruthy()
  return { x: p.x, y: p.y, hw: b.size.x / 2, hh: b.size.y / 2 }
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.05

@component
export class P1DebriefLayoutScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()

    // A comforted run, fed to the recorder (like n2_finish), then the debrief.
    const off: DoseState = { beamOn: false, mode: "cine", tubeAngleDeg: 30, shields: [] }
    const on: DoseState = { ...off, beamOn: true }
    main.recorder.start()
    const run = main.recorder.runs[main.recorder.runs.length - 1]
    for (let i = 0; i < 4 / SAMPLE_DT; i++) run.push(sampleAt(main.hand.spotX, main.hand.spotZ, off, true))
    for (let i = 0; i < 10 / SAMPLE_DT; i++) run.push(sampleAt(main.hand.spotX, main.hand.spotZ + 250, on, false))
    const w = main.rack.worn
    w.apron = w.collar = w.glasses = w.badge = true
    main.showDebrief()
    await sleep(600)
    expect(main.debrief.visible, "debrief open").toBe(true)

    // Debrief buttons.
    const r = box("RetryButton"), a = box("AssessButton"), f = box("FinishButton"), s = box("SourcesButton")
    print(`[p1] retry ${JSON.stringify(r)} assess ${JSON.stringify(a)} finish ${JSON.stringify(f)} sources ${JSON.stringify(s)}`)
    expect(near(r.hw, a.hw) && near(a.hw, f.hw) && near(r.hh, a.hh) && near(a.hh, f.hh), "three buttons same size").toBe(true)
    expect(near(r.y, a.y) && near(a.y, f.y), "one row").toBe(true)
    const inset = r.x - r.hw + CARD_HW
    const gap1 = a.x - a.hw - (r.x + r.hw)
    const gap2 = f.x - f.hw - (a.x + a.hw)
    const right = CARD_HW - (f.x + f.hw)
    const bottom = r.y - r.hh + CARD_HH
    print(`[p1] inset=${inset.toFixed(2)} gaps=${gap1.toFixed(2)},${gap2.toFixed(2)} right=${right.toFixed(2)} bottom=${bottom.toFixed(2)}`)
    expect(inset > 0, "inside the card").toBe(true)
    expect(near(gap1, gap2) && near(gap1, inset) && near(right, inset) && near(bottom, inset), "equal gaps and edge insets").toBe(true)
    expect(s.hw < r.hw && s.hh < r.hh, "Sources is a small chip").toBe(true)
    expect(near(CARD_HW - (s.x + s.hw), inset) && near(CARD_HH - (s.y + s.hh), inset), "chip in the top-right corner, same inset").toBe(true)

    // Notes strip buttons.
    const t = box("NotesToggle"), m = box("NotesMic")
    print(`[p1] notes toggle ${JSON.stringify(t)} mic ${JSON.stringify(m)}`)
    expect(near(t.hw, m.hw) && near(t.hh, m.hh), "strip buttons same size").toBe(true)
    expect(near(t.y, m.y), "strip buttons one row").toBe(true)
    expect(near(t.x - t.hw + STRIP_HW, STRIP_HW - (m.x + m.hw)), "equal inset from the strip ends").toBe(true)
    // Debrief left open for the screenshot; the next scenario resets the lens.
  }
}
