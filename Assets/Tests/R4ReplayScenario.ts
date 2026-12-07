/**
 * LEAF: r4_replay — R4. Replay on the debrief plays the last run back:
 *  1. poseAt() interpolates position and holds events (beam, holding) at their sample;
 *  2. Replay hides the debrief, shows the hologram + strip; the ghost and the shield
 *     follow the recording; the floor shows the recorded beam (ghost ring dose > 0);
 *  3. 2× plays twice as fast; Stop returns to the debrief with the shield put back;
 *  4. the end of the run returns to the debrief by itself.
 * Replay moves you (the world root, never the camera) to a fixed side view and back.
 * Ends with a replay running so a screenshot can follow.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { SAMPLE_DT, sampleAt } from "../Scripts/Debrief"
import { DoseState } from "../Scripts/Dose"
import { poseAt } from "../Scripts/Replay"
import { fmt, getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol

@component
export class R4ReplayScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    await sleep(300)
    const sx = main.hand.spotX, sz = main.hand.spotZ
    const before = await placeUserAt(main, sx, sz + 200) // where you stand at the debrief

    // A synthetic run: 3 s holding the hand (beam off), then 5 s of cine walking back
    // while the shield rolls in. 33 samples = 8 s.
    const off: DoseState = { beamOn: false, mode: "cine", tubeAngleDeg: 30, shields: main.state.shields }
    const on: DoseState = { ...off, beamOn: true }
    main.recorder.start()
    const run = main.recorder.runs[main.recorder.runs.length - 1]
    const n = 8 / SAMPLE_DT + 1
    for (let i = 0; i < n; i++) {
      const t = i * SAMPLE_DT
      const beam = t >= 3
      const z = beam ? sz + (t - 3) * 20 : sz
      run.push(sampleAt(sx, z, beam ? on : off, !beam, { shieldX: 95 - t * 4, shieldZ: -60 + t * 2, yaw: beam ? Math.PI : 0 }))
    }
    main.showDebrief()
    await sleep(500)
    expect(main.debrief.visible, "debrief open").toBe(true)
    const savedShield = main.shield.position

    // 1. Pure interpolation.
    const mid = poseAt(run, 3 + SAMPLE_DT / 2)
    print(`[r4] poseAt(3.125): z=${fmt(mid.z, 2)} (want ${fmt(sz + 2.5, 2)}) beam=${mid.beamOn} holding=${mid.holding} since=${fmt(mid.sinceBeamStart, 3)}`)
    expect(near(mid.z, sz + 2.5, 0.01), "position interpolates between samples").toBe(true)
    expect(mid.beamOn && !mid.holding, "events switch at their sample").toBe(true)
    expect(near(mid.sinceBeamStart, SAMPLE_DT / 2, 1e-6), "time since the beam started").toBe(true)
    expect(poseAt(run, 1).holding, "holding before the beam").toBe(true)

    // 2. Replay starts.
    main.startReplay()
    const ws = getTime()
    await sleep(100)
    expect(main.replay !== null, "replaying").toBe(true)
    expect(main.ghost.visible && main.replayUI.visible, "hologram and strip shown").toBe(true)
    expect(main.debrief.visible, "debrief hidden while replaying").toBe(false)
    const view = main.userLocalPosition()
    print(`[r4] view: you at (${fmt(view.x, 1)}, ${fmt(view.z, 1)}) atReplayView=${main.atReplayView} model=${main.ghost.usesModel}`)
    expect(main.atReplayView, "moved to the side view (world root, not the camera)").toBe(true)
    expect(main.ghost.usesModel, "the nurse model plays you").toBe(true)
    await sleep(1000)
    const r = main.replay!
    const p = r.pose()
    const g = main.ghost.position
    const s = main.shield.position
    print(`[r4] t=${fmt(r.t, 2)} ghost=(${fmt(g.x, 1)}, ${fmt(g.z, 1)}) pose=(${fmt(p.x, 1)}, ${fmt(p.z, 1)}) shield=(${fmt(s.x, 1)}, ${fmt(s.z, 1)}) poseShield=(${fmt(p.shieldX!, 1)}, ${fmt(p.shieldZ!, 1)}) label="${main.replayUI.lastLabel}"`)
    const real = getTime() - ws
    print(`[r4] 1×: replay ${fmt(r.t, 2)} s in ${fmt(real, 2)} s wall`)
    expect(near(r.t / real, 1, 0.15), "1× plays in real time").toBe(true)
    expect(near(g.x, p.x, 0.5) && near(g.z, p.z, 0.5), "ghost follows the recording").toBe(true)
    expect(near(s.x, p.shieldX!, 0.5) && near(s.z, p.shieldZ!, 0.5), "shield follows the recording").toBe(true)
    expect(p.holding, "holding in the first 3 s").toBe(true)

    // 3. 2×, then the beam part.
    main.toggleReplaySpeed()
    const t0 = r.t
    const w0 = getTime()
    await sleep(1000)
    // Ratio of replay time to wall time (sleep can overrun under load).
    const rate = (r.t - t0) / (getTime() - w0)
    print(`[r4] 2×: rate ${fmt(rate, 2)}×; beam=${r.pose().beamOn} ghostDose=${fmt(main.ghostRing.currentDose, 3)} field=${main.field.sceneObject.enabled}`)
    expect(near(rate, 2, 0.3), "2× plays twice as fast").toBe(true)
    expect(r.pose().beamOn, "in the beam part").toBe(true)
    expect(main.ghostRing.currentDose > 0, "ghost ring shows the recorded dose").toBe(true)
    expect(main.trails.visibleCount, "trail drawn as the ghost walks").toBe(1)

    main.stopReplay()
    await sleep(200)
    const back = main.shield.position
    print(`[r4] stop: replay=${main.replay !== null} ghost=${main.ghost.visible} debrief=${main.debrief.visible} shield=(${fmt(back.x, 1)}, ${fmt(back.z, 1)}) saved=(${fmt(savedShield.x, 1)}, ${fmt(savedShield.z, 1)})`)
    expect(main.replay === null && !main.ghost.visible && !main.replayUI.visible, "Stop ends the replay").toBe(true)
    expect(main.debrief.visible, "back to the debrief").toBe(true)
    expect(near(back.x, savedShield.x, 0.5) && near(back.z, savedShield.z, 0.5), "shield put back").toBe(true)
    // You stay at the replay view; the debrief opens in front of you there.
    const ct = main.cameraObject.getTransform()
    const toCard = main.debrief.card.root.getTransform().getWorldPosition().sub(ct.getWorldPosition())
    const ahead = toCard.dot(ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
    print(`[r4] after stop: atView=${main.atReplayView} debrief ${fmt(toCard.length, 0)} cm away, ${fmt(ahead, 0)} cm ahead`)
    expect(main.atReplayView, "still at the replay view after Stop").toBe(true)
    expect(ahead > 50 && toCard.length < 160, "debrief in front of you at the replay view").toBe(true)

    // 4. Played to the end at 2× (8 s → 4 s + 1 s hold), it returns by itself.
    main.startReplay()
    main.toggleReplaySpeed()
    const ended = await waitFor(() => main.replay === null, 8000)
    print(`[r4] auto end: ${ended} debrief=${main.debrief.visible}`)
    expect(ended && main.debrief.visible, "the end returns to the debrief").toBe(true)

    // The next run puts the world back: you start from where you really stood.
    main.retry("learn", false)
    await sleep(100)
    const after = main.userLocalPosition()
    print(`[r4] next run: you at (${fmt(after.x, 1)}, ${fmt(after.z, 1)}) before (${fmt(before.x, 1)}, ${fmt(before.z, 1)})`)
    expect(near(after.x, before.x, 1) && near(after.z, before.z, 1), "next run starts where you stood").toBe(true)

    // For the screenshot: a replay running, the ghost holding the hand.
    main.startReplay()
    await sleep(1200)
  }
}
