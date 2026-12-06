/**
 * LEAF: r1_doctor_runs_case — R1 done criterion. With no nurse pedal, the doctor
 * runs the whole case by voice after Start: Fluoro -> care pause (N3: he waits up to
 * CARE_MAX_S for the nurse to comfort the patient) -> LAO cine (countdown) -> RAO cine
 * (countdown) -> debrief. Checks his spoken cue and the ceiling-monitor state at
 * each step, and that the lab models are in the scene.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { findSceneObjectByName, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { CASE_STEPS } from "../Scripts/CaseState"
import { CARE_MAX_S, CUE_GAP_S, TIMEOUT_S } from "../Scripts/UmbraMain"
import { getMain, waitFor } from "./UmbraTestUtils"

@component
export class R1DoctorRunsCaseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    try {
      for (const name of ["Cardiologist", "Patient", "CArm", "CArmCollar", "CeilingMonitors"]) {
        expect(findSceneObjectByName(name), `${name} in the lab`).toBeTruthy()
      }
      expect(findInteractableByName("PedalButton", undefined, true), "no nurse pedal").toBeFalsy()

      main.autoRun = true
      if (main.started) main.resetSession()
      else {
        main.startCase()
        main.gownUpDone() // R3a: Ready on the gown-up sign starts the time-out
      }
      const firstWait = (TIMEOUT_S + 3) * 1000

      // Step 1: doctor says "Fluoro", beam on in fluoro, monitor shows it.
      expect(await waitFor(() => main.state.beamOn, firstWait), "doctor fires Fluoro without a nurse pedal").toBe(true)
      print(`[r1] step1 line=${main.audio.lastDoctorLine} monitor="${main.hud.monitorText}"`)
      expect(main.state.mode).toBe("fluoro")
      expect(main.audio.lastDoctorLine, "doctor said Fluoro").toBe("fluoro")
      expect(main.hud.monitorText.indexOf("FLUORO") === 0, "monitor shows FLUORO").toBe(true)

      // Step 2: beam off, then "Going LAO" ... "Cine!" and the cine beam.
      expect(await waitFor(() => !main.state.beamOn, (CASE_STEPS[0].beamSeconds + 2) * 1000), "Fluoro ends").toBe(true)
      expect(main.hud.monitorText.indexOf("BEAM OFF") === 0, "monitor shows BEAM OFF between steps").toBe(true)
      // Nobody takes the hand here: he waits CARE_MAX_S, says "Going LAO", counts down 3 s.
      expect(await waitFor(() => main.state.phase === "countdown", (CARE_MAX_S + 4) * 1000), "LAO countdown after the care pause").toBe(true)
      expect(main.hud.monitorText.indexOf("CINE IN") === 0, "monitor counts down for LAO").toBe(true)
      expect(await waitFor(() => main.state.beamOn, 5000), "doctor fires LAO cine").toBe(true)
      print(`[r1] step2 line=${main.audio.lastDoctorLine} monitor="${main.hud.monitorText}"`)
      expect(main.state.mode).toBe("cine")
      expect(main.audio.lastDoctorLine, "doctor called Cine").toBe("cine")
      expect(main.hud.monitorText.indexOf("CINE\nLAO") === 0, "monitor shows CINE · LAO").toBe(true)

      // Step 3: countdown on the monitor, then RAO cine.
      expect(await waitFor(() => main.state.phase === "countdown", (CASE_STEPS[1].beamSeconds + CUE_GAP_S + 5) * 1000), "RAO countdown").toBe(true)
      expect(main.hud.monitorText.indexOf("CINE IN") === 0, "monitor counts down").toBe(true)
      expect(await waitFor(() => main.state.beamOn, 5000), "RAO cine fires").toBe(true)
      expect(main.hud.monitorText.indexOf("CINE\nRAO") === 0, "monitor shows CINE · RAO").toBe(true)

      // End: debrief opens and the doctor calls beam off.
      expect(await waitFor(() => main.debrief.visible, (CASE_STEPS[2].beamSeconds + 3) * 1000), "debrief after the case").toBe(true)
      expect(main.audio.lastDoctorLine, "doctor said all done").toBe("done")
      print(`[r1] done line=${main.audio.lastDoctorLine} monitor="${main.hud.monitorText}"`)
    } finally {
      main.autoRun = false
      main.resetSession()
    }
  }
}
