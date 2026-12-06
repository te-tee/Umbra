/**
 * LEAF: n1_reflection_notes — notes are taken at the end of a round, optional,
 * by voice or quick notes, and the latest one coaches the next run.
 * Pure: Notes cleans text, drops empty notes, wrapText keeps every word.
 * Live: strip hidden while the beam is on; the debrief opens with the strip
 * collapsed; no note -> no plan line next run; a fake final transcript (headless
 * previews get no mic audio) lands in the panel without opening it; the arrow
 * opens the panel and a quick note adds a chip note; an ASR error shows the
 * fallback and opens the quick notes; next run a collapsed Notes strip sits on
 * the coach card and opens to the full notes; a coach warning collapses it.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { Notes, QUICK_NOTES, wrapText } from "../Scripts/Notes"
import { RUN_NOTE_LINES, RUN_ROWS, VOICE_OFF_TEXT, runPanelLines } from "../Scripts/NotesUI"
import { getMain, placeUserAt, waitFor } from "./UmbraTestUtils"

@component
export class N1NotesScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    // ---- pure store ----
    const pure = new Notes()
    expect(pure.add("   ", "voice", 0), "empty note dropped").toBe(null)
    const n = pure.add("  step   back on cine ", "voice", 0)
    expect(n !== null && n.text === "Step back on cine", "trimmed + capitalised").toBe(true)
    const long = "Don't forget to wear the glasses before the first fluoro shot"
    const wrapped = wrapText(long, 20)
    expect(wrapped.every((l) => l.length <= 20), "lines within width").toBe(true)
    expect(wrapped.join(" "), "no word lost").toBe(long)
    // Run panel: newest RUN_ROWS notes only, each at most RUN_NOTE_LINES lines.
    const many = new Notes()
    many.add("first note", "chip", 0)
    many.add("second note", "chip", 0)
    many.add("a very long third note that goes on and on about the shield and the cine and the glasses and the badge", "voice", 0)
    const lines = runPanelLines(many.all())
    const blocks = lines.join("\n").split("\n\n")
    expect(blocks.length, "only the newest notes during a run").toBe(RUN_ROWS)
    expect(blocks.every((b) => b.split("\n").length <= RUN_NOTE_LINES), "each note clipped to max lines").toBe(true)
    expect(lines.join(" ").indexOf("First note") < 0, "oldest note left out").toBe(true)
    // Delete.
    const second = many.all()[1]
    expect(many.remove(second) && many.count === 2, "remove one note").toBe(true)

    // ---- live ----
    const main = getMain()
    const ui = main.notesUI
    const interactor = new DefaultLeafInteractor()
    const press = async (name: string) => {
      const target = findInteractableByName(name, undefined, true)
      expect(target, `${name} interactable`).toBeTruthy()
      await interactor.trigger(target)
      await sleep(400)
    }
    main.autoRun = false
    if (main.started) main.resetSession()
    else main.startCase()
    try {
      // Beam on: no strip (the debrief is closed).
      main.onPedal()
      await sleep(400)
      expect(main.state.beamOn, "beam on").toBe(true)
      expect(ui.visible, "strip hidden while the beam is on").toBe(false)

      // Round ends: strip shows, collapsed, with the optional hint.
      main.showDebrief()
      await sleep(400)
      expect(ui.visible, "strip on the debrief").toBe(true)
      expect(ui.expanded, "collapsed by default").toBe(false)
      expect(ui.panel.enabled, "panel hidden when collapsed").toBe(false)
      print(`[n1] strip: "${ui.middleText}"`)

      // Skipping is fine: next run has no plan line.
      main.retry("learn", false)
      await sleep(600)
      expect(main.coachUI.visible, "coach card shows next run").toBe(true)
      expect(main.runNotes.visible, "no note -> no notes strip").toBe(false)

      // Voice note (fake transcript: partial, then final) at the next debrief.
      main.onPedal()
      await sleep(300)
      main.showDebrief()
      await sleep(400)
      ui.voice.start()
      expect(ui.voice.listening, "listening after Speak").toBe(true)
      ui.voice.handleTranscript("stand behind the shield before", false)
      expect(ui.middleText.indexOf("Listening") === 0, "strip shows the live transcript").toBe(true)
      ui.voice.handleTranscript("stand behind the shield before cine", true)
      await sleep(200)
      const latest = main.notes.latest()
      print(`[n1] voice note: "${latest ? latest.text : "none"}" (${latest ? latest.source : "-"}) | rows=${JSON.stringify(ui.rowTexts)}`)
      expect(latest !== null && latest.text === "Stand behind the shield before cine" && latest.source === "voice", "final transcript -> note").toBe(true)
      expect(ui.voice.listening, "one phrase = one note").toBe(false)
      expect(ui.rowTexts[0].indexOf("Stand behind the shield") >= 0, "note in the panel").toBe(true)
      expect(ui.expanded, "panel stays collapsed after a voice note").toBe(false)

      // Arrow opens the panel; a quick note adds a chip note.
      await press("NotesToggle")
      expect(ui.expanded, "arrow opens the panel").toBe(true)
      await press("NotesQuick0")
      const chip = main.notes.latest()
      expect(chip !== null && chip.text === QUICK_NOTES[0] && chip.source === "chip", "quick note added").toBe(true)
      expect(main.notes.count, "two notes").toBe(2)
      // Delete the newest (the quick note) from the panel, then add it back for the run check.
      await press("NotesDelete0")
      expect(main.notes.count, "Delete removes a note").toBe(1)
      expect(main.notes.latest()!.text, "the right note was deleted").toBe("Stand behind the shield before cine")
      await press("NotesQuick0")
      await press("NotesToggle")
      expect(ui.expanded, "arrow collapses it again").toBe(false)

      // ASR error (not logged in / no internet): fallback text, quick notes open.
      ui.voice.start()
      ui.voice.handleError(2)
      await sleep(200)
      print(`[n1] error: state=${ui.voice.state} status="${ui.statusText}"`)
      expect(ui.voice.state, "voice unavailable").toBe("unavailable")
      expect(ui.statusText, "fallback line").toBe(VOICE_OFF_TEXT)
      expect(ui.expanded, "quick notes open on error").toBe(true)

      // Next run: collapsed Notes strip on the coach card; pinch -> full notes, newest first.
      main.retry("learn", false)
      const shown = await waitFor(() => main.runNotes.visible, 3000)
      expect(shown, "notes strip shows next run").toBe(true)
      expect(main.runNotes.expanded, "run strip collapsed by default").toBe(false)
      expect(ui.visible, "debrief strip gone once the run starts").toBe(false)
      await press("RunNotesToggle")
      print(`[n1] run panel: ${JSON.stringify(main.runNotes.lines)}`)
      expect(main.runNotes.expanded, "pinch opens the run notes").toBe(true)
      expect(main.runNotes.panelBottom >= 0, "open notes stay above the coach card").toBe(true)
      expect(main.runNotes.lines[0], "newest note first, in full").toBe(QUICK_NOTES[0])
      expect(main.runNotes.lines.join(" ").indexOf("Stand behind the shield before cine") >= 0, "older note in full").toBe(true)
      // A coach warning collapses it: unshielded at the hand spot in RAO cine (as r1_coach_warns).
      main.shield.sceneObject.getTransform().setLocalPosition(new vec3(260, 0, 120)) // well away
      const st = main.state
      st.phase = "beam"
      st.stepIndex = 2
      st.beamOn = true
      st.mode = "cine"
      st.tubeAngleDeg = -30
      st.beamElapsed = 0
      await placeUserAt(main, main.hand.spotX, main.hand.spotZ)
      const collapsed = await waitFor(() => !main.runNotes.expanded, 3000)
      print(`[n1] warn=${main.advice ? main.advice.warn : "-"} expanded=${main.runNotes.expanded}`)
      expect(collapsed, "warning collapses the notes").toBe(true)
    } finally {
      main.resetSession()
    }
  }
}
