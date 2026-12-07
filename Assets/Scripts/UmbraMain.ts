/**
 * UmbraMain.ts — entry point. Builds the world root and runs the case:
 * doctor's pedal -> timeline (Fluoro -> LAO -> RAO cine) -> field / ring / ticks;
 * patient asks at LAO, hand can be taken, shield casts its shadow via dose().
 * M4: the trail is recorded from the first pedal tap; at case end the debrief
 * (trails + card) shows; Retry resets the case and records the next run.
 * M6: shadow edge while the beam is on; debrief tells the hand-in-shadow time.
 * M5: intro card gates the case; isodose lines; sources card; fixed teaching-model label.
 * R1: real lab models (CC-BY GLBs); the DOCTOR runs the beam: after Start he
 * speaks the time-out, then cues each step ("Fluoro", "Going LAO", "Cine!"),
 * with subtitles and the beam state on the ceiling monitors. No nurse pedal.
 * Inputs: cameraObject, vertexMaterial; optional voice clips and model prefabs.
 * R2: "Umbra glass" UI (devpost/ui-system.md). The coach card travels with you and
 * carries the case status (phase, beam, your chip from youChip()). Debrief = verdict,
 * your dose as % of standing at the bed, hand held, one fix line; Retry or With coach.
 * R3a: after Start comes Prep: gown up from the rack (apron, collar, glasses, badge),
 * then Ready starts the doctor's time-out; skipped gear reaches the debrief. Learn runs
 * show in-place tooltips on the tube, detector and shield shadow.
 * R3b: two run modes. Learn = coach, tooltips, field, ring, isodose lines, tick.
 * Assess = only the doctor's voice and the patient (nothing dose-related shows);
 * its debrief reveals the trail, Pass / Try again and one line per cue.
 * N3: comfort between runs. After Fluoro the patient asks; the doctor waits until the
 * hand has been held COMFORT_MIN_S (or CARE_MAX_S), then "Going LAO" + a 3 s countdown.
 * The hand is takeable only in "ready" (beam off). Beam fires while holding or unshielded
 * at the patient -> red edge pulse (EdgeWarning) + coach, then the hand lets go.
 * Must not: compute dose (Dose.ts) or move the camera (move worldRoot instead).
 */
import { CaseState } from "./CaseState"
import { CoachAdvice, WARN_DOSE, coach } from "./Coach"
import { CoachUI } from "./CoachUI"
import { CueArrow } from "./CueArrow"
import { COMFORT_MIN_S, RunSummary, TrailRecorder, assessPass, assessResult, cueResponses, doseRatio, sessionSummary, summarize, verdict, zoneOf } from "./Debrief"
import { EDGE_WARN_S, EdgeWarning } from "./EdgeWarning"
import { FinishUI } from "./FinishUI"
import { DebriefUI, RunMode } from "./DebriefUI"
import { Notes } from "./Notes"
import { NotesUI, RunNotesStrip } from "./NotesUI"
import { IntroUI } from "./IntroUI"
import { IsodoseLines } from "./IsodoseLines"
import { LabShell } from "./LabShell"
import { ShadowEdge } from "./ShadowEdge"
import { SourcesUI } from "./SourcesUI"
import { DoseState, ISO_X, ISO_Z, YouChip, doseLevel, inShadow, youChip } from "./Dose"
import { GhostNurse } from "./GhostNurse"
import { ReplayPlayer, ReplayPose, clockText, poseState } from "./Replay"
import { ReplayUI } from "./ReplayUI"
import { FloorField } from "./FloorField"
import { FloorSpecks } from "./FloorSpecks"
import { Gear, GearId, GearRack } from "./GearRack"
import { Tooltips } from "./Tooltips"
import { FootRing } from "./FootRing"
import { PatientHand } from "./PatientHand"
import { Room } from "./Room"
import { LEAD_TOP, Shield } from "./Shield"
import { TrailView } from "./TrailView"
import { DoctorLine, UmbraAudio } from "./UmbraAudio"
import { UmbraHudUI } from "./UmbraHudUI"

/**
 * R4 replay view (world-root frame, cm): Phyo's pick from the preview (2026-12-07): far out on the nurse's side,
 * diagonal from the foot end (~9 m), looking back past the shield at the table and the walked trail.
 */
export const REPLAY_VIEW = new vec3(693, 0, 474)
const REPLAY_LOOK_AT = new vec3(ISO_X - 73, 0, ISO_Z + 109)
const PATIENT_ASKS_AT_STEP = 1 // asks when Fluoro ends, as LAO becomes next
const TOAST_TEXT = "2× the distance ≈ ¼ the dose"
/** Seconds from Start to the first beam: the time-out line (~9 s) plays first. */
export const TIMEOUT_S = 10
/** Seconds between a beam ending and the doctor's next cue. */
export const CUE_GAP_S = 4
/** N3 care pause: the doctor waits at most this long for the nurse to comfort the patient. */
export const CARE_MAX_S = 12
/** After COMFORT_MIN_S of comfort, the doctor waits this beat before "Going LAO". */
const CARE_BEAT_S = 1
/** Seconds after Retry before the doctor's first cue (no second time-out). */
const RETRY_GAP_S = 3
/** Minimum seconds between two warning beeps. */
const WARN_BEEP_GAP_S = 3
/** What the doctor says before each step fires, and how long until it fires. */
const STEP_CUES: { line: DoctorLine; caption: string; delay: number }[] = [
  { line: "fluoro", caption: "“Fluoro.”", delay: 0.9 },
  { line: "lao", caption: "“Going LAO.”", delay: 1.7 },
  { line: "rao", caption: "“Going RAO.”", delay: 1.8 },
]

interface Timed {
  at: number
  fn: () => void
}

@component
export class UmbraMain extends BaseScriptComponent {
  @input
  @hint("The Specs camera (Camera Object)")
  cameraObject!: SceneObject

  @input
  @hint("Vertex-colour material (vertexBaseColorMaterial)")
  vertexMaterial!: Material

  @input
  @hint("Floor height relative to the head at start, cm")
  floorY: number = -160

  @input
  @allowUndefined
  @hint("Patient line: Can you stay with me?")
  voiceStayClip!: AudioTrackAsset

  @input
  @allowUndefined
  @hint("Patient line: Thank you")
  voiceThanksClip!: AudioTrackAsset

  @input
  @allowUndefined
  tableModel!: ObjectPrefab

  @input
  @allowUndefined
  patientModel!: ObjectPrefab

  @input
  @allowUndefined
  operatorModel!: ObjectPrefab

  /** R4 replay: "Nurse Surgical Rigged" (bachelorgkv, CC BY 4.0). Unset = a simple glass figure. */
  @input
  @allowUndefined
  nurseModel!: ObjectPrefab

  @input
  @allowUndefined
  @hint("Moving C-arm arc (carm_arc.glb)")
  cArmModel!: ObjectPrefab

  @input
  @allowUndefined
  @hint("Static C-arm collar (carm_collar.glb)")
  cArmCollarModel!: ObjectPrefab

  @input
  @allowUndefined
  ceilingMonitorsModel!: ObjectPrefab

  @input
  @allowUndefined
  ecgModel!: ObjectPrefab

  @input
  @allowUndefined
  ivModel!: ObjectPrefab

  @input
  @allowUndefined
  cartModel!: ObjectPrefab

  @input
  @hint("Also draw the virtual lab room on Spectacles (default: Lens Studio only; on glasses the real lab is the room)")
  labShellOnDevice: boolean = false

  @input
  debugColliders: boolean = false

  readonly state: CaseState = new CaseState()
  worldRoot!: SceneObject
  room!: Room
  /** Virtual lab walls/floor/ceiling; null on device unless labShellOnDevice. */
  labShell: LabShell | null = null
  field!: FloorField
  specks!: FloorSpecks
  ring!: FootRing
  shield!: Shield
  hand!: PatientHand
  /** N3: red edge pulse when the beam fires while you hold the hand or stand unshielded at the patient. */
  edgeWarn!: EdgeWarning
  /** N3: true from the patient's ask until the doctor cues LAO. */
  carePause: boolean = false
  /** Seconds of the care pause so far, and of it holding the hand. */
  careElapsed: number = 0
  careComfort: number = 0
  arrow!: CueArrow
  hud!: UmbraHudUI
  audio!: UmbraAudio
  readonly recorder: TrailRecorder = new TrailRecorder()
  trails!: TrailView
  /** R4 replay: the hologram of you, the dose ring under it, the strip, and the player (null = not replaying). */
  ghost!: GhostNurse
  ghostRing!: FootRing
  replayUI!: ReplayUI
  replay: ReplayPlayer | null = null
  private replaySaved: { shieldX: number; shieldZ: number; angle: number } | null = null
  /** Where the world root was before the replay view; restored when the next run starts (or Finish). */
  private viewSaved: { rootPos: vec3; rootRot: quat } | null = null
  private replayTrailIndex: number = -1
  private replayEndHold: number = 0
  debrief!: DebriefUI
  /** N1: the nurse's reflection notes (session only) and the strip on the debrief card. */
  readonly notes: Notes = new Notes()
  notesUI!: NotesUI
  /** N1: collapsed notes strip above the coach card during the run. */
  runNotes!: RunNotesStrip
  /** Session end card (Finish on the debrief). */
  finish!: FinishUI
  /** Mode of each recorded run (index = run), for the Finish card. */
  runModes: RunMode[] = []
  intro!: IntroUI
  sources!: SourcesUI
  isodose!: IsodoseLines
  shadowEdge!: ShadowEdge
  coachUI!: CoachUI
  rack!: GearRack
  tips!: Tooltips
  /** R3a: true from Start until Ready (or the first beam): gown-up time. */
  prep: boolean = false
  /** "You" chip this frame (for tests). */
  you: YouChip = { state: "ready", level: 0 }
  /** True while the debrief was open when Sources opened (Back returns to it). */
  private sourcesFromDebrief: boolean = false
  /** Coach advice this frame (for tests). */
  advice: CoachAdvice | null = null
  /** 0 = first run; Retry counts up. */
  runNumber: number = 0
  /** The coach gives instructions this run (first run, or "With coach" on the debrief). Warnings show always. */
  mode: RunMode = "learn"
  private lastWarnBeep: number = -1e9
  private wasWarning: boolean = false
  /** False while the intro card is up. */
  started: boolean = false
  private introPlaced: boolean = false
  private sinceStart: number = 0
  /** Summaries shown on the last debrief: [first, latest?] (for tests). */
  lastSummaries: RunSummary[] = []
  /** Ratio shown on the last debrief (null on the first try). */
  lastRatio: number | null = null
  /** True once the "2× ≈ ¼" toast has been shown this run. */
  toastShown: boolean = false
  private beamMinDist: number = 1e9
  private ready: boolean = false
  /** The doctor runs the case by voice. LEAF tests switch this off and call onPedal() themselves. */
  autoRun: boolean = true
  /** Seconds until the doctor cues the next step (while phase is "ready"). */
  private cueWait: number = 0
  private cueQueued: boolean = false
  private timers: Timed[] = []
  private clock: number = 0

  /** Learn runs are coached; Assess runs are not. */
  get coached(): boolean {
    return this.mode === "learn"
  }

  /** Assess: hide everything dose-related. */
  get assess(): boolean {
    return this.mode === "assess"
  }

  get holdingHand(): boolean {
    return this.hand ? this.hand.holding : false
  }

  onAwake(): void {
    if (!this.cameraObject || !this.vertexMaterial) {
      print("UmbraMain: cameraObject and vertexMaterial must be wired in the Inspector.")
      return
    }
    this.worldRoot = global.scene.createSceneObject("WorldRoot")
    this.worldRoot.setParent(this.sceneObject)

    const additive = this.vertexMaterial.clone()
    additive.mainPass.blendMode = BlendMode.Add
    additive.mainPass.depthWrite = false

    const f = this.floorY
    const mat = this.vertexMaterial
    if (global.deviceInfoSystem.isEditor() || this.labShellOnDevice) this.labShell = new LabShell(this.worldRoot, mat, f)
    this.room = new Room(this.worldRoot, mat, additive, f, {
      table: this.tableModel || null,
      patient: this.patientModel || null,
      operator: this.operatorModel || null,
      cArm: this.cArmModel || null,
      collar: this.cArmCollarModel || null,
      ceilingMonitors: this.ceilingMonitorsModel || null,
      ecg: this.ecgModel || null,
      iv: this.ivModel || null,
      cart: this.cartModel || null,
    })
    this.field = new FloorField(this.worldRoot, additive, f)
    this.specks = new FloorSpecks(this.worldRoot, additive, f)
    this.isodose = new IsodoseLines(this.worldRoot, additive, f)
    this.shadowEdge = new ShadowEdge(this.worldRoot, additive, f)
    this.ring = new FootRing(this.worldRoot, mat, f)
    this.shield = new Shield(this.worldRoot, mat, additive, f, 95, -60)
    this.hand = new PatientHand(this.worldRoot, mat, additive, f, () => this.onHandTaken(), () => {})
    this.edgeWarn = new EdgeWarning(this.cameraObject, additive)
    this.arrow = new CueArrow(this.worldRoot, mat)
    const doctorPos = this.room.doctorHead.getTransform().getLocalPosition()
    this.hud = new UmbraHudUI(this.worldRoot, mat, f, doctorPos, this.room.monitorAnchor, new vec3(-85, f + 150, ISO_Z + 10), new vec3(ISO_X, f + 185, -125))
    this.hud.labelShield(this.shield.panel, LEAD_TOP)
    if (this.labShell) this.hud.placeSign("XraySign", "X-RAY IN USE", this.labShell.signPos, this.labShell.signYawDeg)
    this.trails = new TrailView(this.worldRoot, additive, f)
    this.debrief = new DebriefUI(this.worldRoot, mat, (mode) => this.retry(mode), () => this.openSources(), () => this.finishSession(), () => this.startReplay())
    this.ghost = new GhostNurse(this.worldRoot, mat, f, this.nurseModel || null)
    this.ghostRing = new FootRing(this.worldRoot, mat, f)
    this.ghostRing.sceneObject.enabled = false
    this.replayUI = new ReplayUI(this.worldRoot, mat, () => this.toggleReplaySpeed(), () => this.stopReplay())
    this.finish = new FinishUI(this.worldRoot, mat, () => this.startOver())
    this.notesUI = new NotesUI(this.debrief.card.root, this.debrief.card.material, this.notes, () => this.runNumber)
    this.sources = new SourcesUI(this.worldRoot, mat, () => this.closeSources())
    this.intro = new IntroUI(this.worldRoot, mat, () => this.startCase())
    this.coachUI = new CoachUI(this.worldRoot, mat)
    this.runNotes = new RunNotesStrip(this.coachUI.root, this.debrief.card.material)
    this.rack = new GearRack(this.worldRoot, mat, f, (id) => this.onGearTaken(id), () => this.gownUpDone())
    this.tips = new Tooltips(mat, this.room.cArmPivot, this.shield.panel)
    this.audio = new UmbraAudio(this.worldRoot, this.room.cArmPivot, this.room.doctorHead, this.voiceStayClip || null, this.voiceThanksClip || null)

    this.state.shields = [this.shield.segment]
    this.room.setTubeAngle(this.state.tubeAngleDeg)

    if (this.debugColliders) this.setColliderDebugAll(this.worldRoot)
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
    this.ready = true
  }

  private onStart(): void {
    if (!this.ready) return
    this.hand.bind()
    this.notesUI.bind() // before debrief.bind() hides the card
    this.runNotes.bind()
    this.debrief.bind()
    this.sources.bind()
    this.finish.bind()
    this.replayUI.bind()
    this.intro.bind()
    this.rack.bind()
    this.placeIntro()
  }

  private placeIntro(): void {
    const ct = this.cameraObject.getTransform()
    this.intro.card.showInFront(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
  }

  /** Start button: hide the intro and go to Prep (gown up). The doctor waits for Ready. */
  startCase(): void {
    if (this.started) return
    this.started = true
    this.intro.card.hide()
    this.beginPrep()
  }

  /** Prep: the rack is live and the coach says "Gown up first". Also used by LEAF after a reset. */
  beginPrep(): void {
    this.prep = true
    this.rack.setActive(true, !this.assess) // Assess: no "what's left" list, remember the glasses yourself
  }

  /** Gear the nurse put on (live view of the rack). */
  get gear(): Gear {
    return this.rack.worn
  }

  private onGearTaken(_id: GearId): void {
    this.audio.playChime()
  }

  /** Ready on the gown-up sign: Prep ends, the doctor calls the time-out, then runs the case. */
  gownUpDone(): void {
    if (!this.prep) return
    this.endPrep()
    // The spoken time-out opens the session; later runs start after a short gap.
    if (this.runNumber > 0) {
      this.armCue(RETRY_GAP_S)
      return
    }
    this.armCue(TIMEOUT_S)
    if (this.autoRun) this.say("timeout", "“Time out, everyone…”", 4)
  }

  private endPrep(): void {
    this.prep = false
    this.rack.setActive(false)
  }

  /** Doctor speaks + subtitle. */
  private say(line: DoctorLine, caption: string, seconds: number): void {
    this.audio.playDoctor(line)
    this.hud.showDoctorLine(caption, seconds)
  }

  private armCue(seconds: number): void {
    this.cueWait = seconds
    this.cueQueued = false
  }

  private after(seconds: number, fn: () => void): void {
    this.timers.push({ at: this.clock + seconds, fn })
  }

  /** Doctor's cue for the step that is ready: speak, then press his pedal. */
  private cueStep(): void {
    this.cueQueued = true
    const cue = STEP_CUES[Math.min(this.state.stepIndex, STEP_CUES.length - 1)]
    this.say(cue.line, cue.caption, 2)
    const step = this.state.stepIndex
    this.after(cue.delay, () => {
      if (this.state.stepIndex !== step || this.state.phase !== "ready") return
      this.onPedal()
      if (this.state.step.countdownSeconds > 0) this.say("cineCountdown", "“Cine in 3, 2, 1…”", 3)
    })
  }

  private updateDoctor(dt: number): void {
    this.clock += dt
    const due = this.timers.filter((t) => t.at <= this.clock)
    this.timers = this.timers.filter((t) => t.at > this.clock)
    for (const t of due) t.fn()
    if (!this.autoRun || !this.started || this.prep || this.state.phase !== "ready" || this.cueQueued) return
    if (this.debrief.card.visible || this.sources.card.visible || this.finish.card.visible) return
    if (this.carePause) {
      this.updateCarePause(dt)
      return
    }
    this.cueWait -= dt
    if (this.cueWait <= 0) this.cueStep()
  }

  /** N3: the doctor waits for the nurse to comfort the patient (or CARE_MAX_S), then cues LAO after a beat. */
  private updateCarePause(dt: number): void {
    this.careElapsed += dt
    if (this.hand.holding) this.careComfort += dt
    if (this.careComfort >= COMFORT_MIN_S || this.careElapsed >= CARE_MAX_S) {
      this.carePause = false
      this.armCue(this.careComfort >= COMFORT_MIN_S ? CARE_BEAT_S : 0)
    }
  }

  /** Beam state for the ceiling monitors. */
  private monitorText(): string {
    const a = Math.round(this.state.tubeAngleDeg)
    const proj = (a >= 0 ? "LAO " : "RAO ") + Math.abs(a) + "°"
    if (this.state.phase === "countdown") return "CINE IN " + Math.ceil(this.state.countdownLeft) + "\n" + proj
    if (!this.state.beamOn) return "BEAM OFF\n" + proj
    return (this.state.mode === "cine" ? "CINE\n" : "FLUORO\n") + proj
  }

  openSources(): void {
    this.sourcesFromDebrief = this.debrief.visible
    this.debrief.hide()
    const ct = this.cameraObject.getTransform()
    this.sources.card.showInFront(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
  }

  private closeSources(): void {
    this.sources.card.hide()
    if (this.sourcesFromDebrief) this.debrief.reopen()
  }

  /** The doctor's pedal: run the next step (ignored unless ready). Tests call this directly. */
  onPedal(): void {
    if (!this.started) return
    if (this.prep) this.endPrep() // tests drive the beam directly: gown-up is over
    if (this.state.phase === "ready" && this.state.stepIndex === 0 && !this.recorder.isRecording) this.recorder.start()
    if (!this.state.pressPedal()) return
    this.room.swingTo(this.state.step.angleDeg)
    if (this.state.phase === "countdown") this.audio.playServo()
    else this.onBeamStart()
  }

  private onBeamStart(): void {
    this.beamMinDist = 1e9
    if (this.autoRun && this.state.mode === "cine") this.say("cine", "“Cine!”", 1.5)
    if (this.atPatientWhenBeamFires()) {
      this.edgeWarn.fire()
      // Still holding after the warning: the hand lets go (nobody holds a patient through an exposure).
      this.after(EDGE_WARN_S, () => this.hand.release())
    }
  }

  /** N3: holding the hand, or unshielded at the table edge / in the hand spot, as the beam fires. */
  atPatientWhenBeamFires(): boolean {
    if (this.hand.holding) return true
    const u = this.userLocalPosition()
    if (inShadow(u.x, u.z, this.state.shields)) return false
    return this.hand.inSpot || zoneOf(u.x, u.z) === "at the table edge"
  }

  /** Patient asks the moment Fluoro ends (Phyo's play-test): before the doctor's "Going LAO". */
  private patientAsks(): void {
    this.hud.showCaption("“Nurse… can you stay with me?”", 4)
    this.audio.playStay()
    this.hand.activate()
    this.carePause = true
    this.careElapsed = 0
    this.careComfort = 0
  }

  private onHandTaken(): void {
    this.hud.showCaption("“Thank you.”", 2.5)
    this.audio.playThanks()
  }

  /** User head position in the world-root frame. */
  userLocalPosition(): vec3 {
    const p = this.cameraObject.getTransform().getWorldPosition()
    return this.worldRoot.getTransform().getInvertedWorldTransform().multiplyPoint(p)
  }

  private onUpdate(): void {
    if (!this.ready) return
    const dt = getDeltaTime()
    const ev = this.state.tick(dt)
    // R4: while replaying, the floor shows the recording, not the (finished) live case.
    let vis: DoseState = this.state
    let visElapsed = this.state.beamElapsed
    if (this.replay) {
      const p = this.updateReplay(dt)
      vis = poseState(p, this.state.shields)
      visElapsed = p.sinceBeamStart
    }
    if (ev === "beamStart") this.onBeamStart()
    if (ev === "beamEnd") {
      this.audio.playChime()
      // stepIndex has already advanced: 1 = Fluoro just ended.
      if (this.state.stepIndex === PATIENT_ASKS_AT_STEP) this.patientAsks()
      this.armCue(CUE_GAP_S)
    }
    if (ev === "caseEnd") {
      if (this.autoRun) this.say("done", "“Beam off. All done.”", 2.5)
      this.showDebrief()
    }
    this.updateDoctor(dt)
    this.hud.setMonitor(this.monitorText(), this.state.beamOn || this.state.phase === "countdown")
    if (this.labShell) this.labShell.setXray(vis.beamOn)

    this.room.update(dt)
    this.shield.update()
    this.shield.setWindowGrabbable(!this.hand.active)
    const user = this.userLocalPosition()
    this.hand.takeable = this.state.phase === "ready" && !this.replay // N3: only between runs
    this.hand.update(user, dt)
    this.edgeWarn.update(dt)
    const sp = this.shield.position
    this.recorder.tick(dt, user.x, user.z, this.state, this.hand.holding, { shieldX: sp.x, shieldZ: sp.z, yaw: this.userYaw() })
    this.field.update(dt, vis, visElapsed)
    this.specks.update(dt, vis)
    this.isodose.update(dt, vis, visElapsed)
    this.shadowEdge.update(dt, vis, visElapsed)
    for (let i = 0; i < 2; i++) this.hud.setIsodoseLabel(i, this.assess ? null : this.isodose.labelPoint(i))
    this.ring.update(user, this.state)
    if (this.replay) this.ghostRing.update(this.ghost.position, vis)
    if (this.assess && !this.replay) {
      // Assess: only the doctor's voice and the patient remain.
      this.field.sceneObject.enabled = false
      this.specks.sceneObject.enabled = false
      this.isodose.sceneObject.enabled = false
      this.shadowEdge.sceneObject.enabled = false
      this.ring.sceneObject.enabled = false
    } else {
      this.field.sceneObject.enabled = true
      this.specks.sceneObject.enabled = true
      this.ring.sceneObject.enabled = !this.replay // the ghost's ring replaces yours in a replay
    }
    if (this.replay) this.audio.setDoseLevel(doseLevel(this.ghostRing.currentDose), vis.beamOn)
    else this.audio.setDoseLevel(doseLevel(this.ring.currentDose), this.state.beamOn && !this.assess)

    const counting = this.state.phase === "countdown"
    this.hud.setCountdown(counting && !this.assess ? this.state.countdownLeft : 0, this.state.step.label)
    this.arrow.update((counting || this.room.isSwinging) && !this.assess && !this.replay, this.cameraObject, this.room.cArmPivot.getTransform().getWorldPosition())
    if (!this.assess && !this.replay) this.updateToast(user)

    const ct = this.cameraObject.getTransform()
    this.hud.update(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
    const cards = [this.intro.card, this.debrief.card, this.sources.card, this.finish.card]
    for (const c of cards) c.tick(dt)
    this.replayUI.card.tick(dt)
    if (this.replay) this.replayUI.follow(ct.getWorldPosition(), ct.getWorldRotation())
    this.notesUI.tick(dt)
    const card = cards.find((c) => c.visible)
    this.updateCoach(user, dt, card !== undefined || this.replay !== null, ct)
    this.hud.followHead(ct.getWorldPosition(), ct.getWorldRotation(), card ? card.root : null, card ? card.halfH : 0, this.started && this.state.phase !== "done")

    // The head pose settles just after start: re-place the intro once.
    this.sinceStart += dt
    if (!this.introPlaced && this.sinceStart > 0.5) {
      this.introPlaced = true
      if (!this.started) this.placeIntro()
    }
  }

  /** Training coach: instructions on the first run, exposure warning on every run. */
  private updateCoach(user: vec3, dt: number, cardOpen: boolean, ct: Transform): void {
    const advice = coach({
      state: this.state,
      phase: this.state.phase,
      running: this.started && this.state.phase !== "done",
      userX: user.x,
      userZ: user.z,
      handActive: this.hand.active,
      holding: this.hand.holding,
      swinging: this.room.isSwinging,
      coached: this.coached,
      edgeWarning: this.edgeWarn.visible,
    })
    if (this.prep && this.state.phase !== "ready") this.endPrep() // a beam started some other way
    // Prep overrides the coach: gown up first (every run that starts in Prep, coached or not).
    const shown: CoachAdvice = this.prep ? { id: "gownUp", warn: false, steps: 0, dose: 0 } : advice
    this.advice = shown
    this.you = youChip(user.x, user.z, this.state, WARN_DOSE)
    const p = this.state.phase
    const beam = p === "countdown" ? "countdown" : !this.state.beamOn ? "off" : this.state.mode === "cine" ? "cine" : "fluoro"
    const status = { phase: this.phaseIndex(), beam, countdownLeft: this.state.countdownLeft, you: this.you } as const
    const show = this.started && p !== "done" && !cardOpen && (!this.assess || this.prep)
    this.coachUI.update(shown, status, show, ct.getWorldPosition(), ct.getWorldRotation(), dt)
    this.runNotes.update(this.notes, shown.warn)
    // Learn-run tooltips: coached runs only, after Prep, while the case runs and no card is open.
    this.tips.setVisible(this.coached && show && !this.prep)
    this.tips.update(ct.getWorldPosition())
    if (advice.warn && !this.assess && !this.wasWarning && this.clock - this.lastWarnBeep >= WARN_BEEP_GAP_S) {
      this.audio.playWarn()
      this.lastWarnBeep = this.clock
    }
    this.wasWarning = advice.warn
  }

  /** Stepper index into PHASES: Prep until the first beam, then the running/next step (last step once done; the card is hidden then). */
  phaseIndex(): number {
    if (this.state.phase === "done") return 3
    const firstBeamDone = this.state.stepIndex > 0 || this.state.phase !== "ready"
    return firstBeamDone ? this.state.stepIndex + 1 : 0
  }

  /** Case over: freeze the trail, draw first + latest runs, show the card. */
  showDebrief(): void {
    this.recorder.stop()
    const runs = this.recorder.runs
    if (runs.length === 0) return
    const ref = { x: this.hand.spotX, z: this.hand.spotZ }
    const first = summarize(runs[0], ref)
    const latest = summarize(runs[runs.length - 1], ref)
    this.lastSummaries = runs.length > 1 ? [first, latest] : [first]
    this.lastRatio = runs.length > 1 ? doseRatio(first, latest) : null
    this.trails.show(runs)
    this.hand.reset()
    this.runModes[runs.length - 1] = this.mode
    const ct = this.cameraObject.getTransform()
    this.debrief.show(
      {
        runIndex: runs.length - 1,
        mode: this.mode,
        verdict: verdict(latest),
        share: latest.share,
        firstShare: runs.length > 1 ? first.share : null,
        comfortSeconds: latest.comfortSeconds,
        handBeamSeconds: latest.handBeamSeconds,
        gear: { ...this.rack.worn },
        pass: assessPass(latest),
        result: assessResult(latest),
        cues: cueResponses(runs[runs.length - 1], WARN_DOSE),
      },
      ct.getWorldPosition(),
      ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)),
    )
    this.notesUI.onDebriefShown()
  }

  /** Finish on the debrief: end the session with a summary card (no more cases until Start over). */
  finishSession(): void {
    const runs = this.recorder.runs
    const ref = { x: this.hand.spotX, z: this.hand.spotZ }
    const sums = runs.map((r) => summarize(r, ref))
    const modes = runs.map((_, i) => this.runModes[i] || "learn")
    this.restoreView()
    this.debrief.hide()
    this.sources.card.hide()
    this.trails.hide()
    const ct = this.cameraObject.getTransform()
    this.finish.show(sessionSummary(sums, modes), this.notes.all(), ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
  }

  /** Start over on the Finish card: a fresh session for the next person (runs and notes cleared), back to the intro. */
  startOver(): void {
    this.finish.hide()
    this.resetSession()
    this.started = false
    this.placeIntro()
  }

  /** Retry: back to step 1; past runs are kept for the next debrief. mode: Learn (coached, field) or Assess. */
  retry(mode: RunMode = "learn", gownUp: boolean = true): void {
    this.restoreView()
    this.debrief.hide()
    this.sources.card.hide()
    this.trails.hide()
    this.state.reset()
    this.room.swingTo(this.state.tubeAngleDeg)
    this.hand.reset()
    this.edgeWarn.reset()
    this.carePause = false
    this.timers = []
    this.armCue(RETRY_GAP_S)
    this.runNumber++
    this.mode = mode
    // Every case starts with gowning up: the gear goes back on the rack (taken off between cases).
    this.endPrep()
    if (gownUp) {
      this.rack.reset()
      this.beginPrep()
    }
  }

  /** Facing in the world-root frame (radians, 0 = +z), from the camera's forward. */
  userYaw(): number {
    const ct = this.cameraObject.getTransform()
    const fw = this.worldRoot.getTransform().getInvertedWorldTransform().multiplyDirection(ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
    return Math.atan2(fw.x, fw.z)
  }

  /** R4: Replay on the debrief — play the last run back with the hologram. */
  startReplay(): void {
    const runs = this.recorder.runs
    if (this.replay || runs.length === 0 || runs[runs.length - 1].length < 2) return
    this.replay = new ReplayPlayer(runs[runs.length - 1])
    const sp = this.shield.position
    const rt = this.worldRoot.getTransform()
    this.replaySaved = { shieldX: sp.x, shieldZ: sp.z, angle: this.state.tubeAngleDeg }
    if (!this.viewSaved) this.viewSaved = { rootPos: rt.getWorldPosition(), rootRot: rt.getWorldRotation() }
    this.moveToReplayView()
    this.replayTrailIndex = -1
    this.replayEndHold = 0
    this.debrief.hide()
    this.sources.card.hide()
    this.trails.clear()
    this.ghost.show(true)
    this.ghostRing.sceneObject.enabled = true
    const ct = this.cameraObject.getTransform()
    this.replayUI.open(ct.getWorldPosition(), ct.getWorldRotation())
    this.updateReplay(0)
  }

  toggleReplaySpeed(): void {
    if (this.replay) this.replay.toggleSpeed()
  }

  /**
   * Stop (or the end): put the shield and C-arm back, redraw the trails and open the debrief in front of you.
   * You stay at the replay view (Phyo: the debrief in front of my replay view); the world goes back when
   * the next run starts or at Finish (restoreView), so the next case starts from where you really stand.
   */
  stopReplay(): void {
    if (!this.replay) return
    this.replay = null
    this.ghost.show(false)
    this.ghostRing.sceneObject.enabled = false
    this.replayUI.hide()
    if (this.replaySaved) {
      this.shield.moveTo(this.replaySaved.shieldX, this.replaySaved.shieldZ)
      this.room.swingTo(this.replaySaved.angle)
    }
    this.trails.show(this.recorder.runs)
    const ct = this.cameraObject.getTransform()
    this.debrief.card.showInFront(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
  }

  /** Back from the replay view to where you stood (the camera never moved; only the world root did). */
  restoreView(): void {
    if (!this.viewSaved) return
    const rt = this.worldRoot.getTransform()
    rt.setWorldRotation(this.viewSaved.rootRot)
    rt.setWorldPosition(this.viewSaved.rootPos)
    this.viewSaved = null
  }

  /** One replay frame: advance the clock, pose the ghost, shield, C-arm and trail. */
  private updateReplay(dt: number): ReplayPose {
    const r = this.replay as ReplayPlayer
    r.tick(dt)
    const p = r.pose()
    this.ghost.setPose(p.x, p.z, p.yaw)
    this.ghost.setReach(p.holding ? this.hand.handObject.getTransform().getWorldPosition() : null)
    if (p.shieldX !== null && p.shieldZ !== null) this.shield.moveTo(p.shieldX, p.shieldZ)
    this.room.swingTo(p.tubeAngleDeg)
    if (p.index !== this.replayTrailIndex) {
      this.replayTrailIndex = p.index
      this.trails.showProgress(r.samples, p.index + 1)
    }
    this.replayUI.set("Replay · your last run · " + clockText(r.t, r.duration), r.progress, r.speed)
    if (r.done) {
      this.replayEndHold += dt
      if (this.replayEndHold >= 1) this.stopReplay()
    }
    return p
  }

  /**
   * Replay view: move the world root (never the camera) so you stand at REPLAY_VIEW, looking at
   * the nurse's side of the table. The nurse can't walk into you or behind you.
   */
  private moveToReplayView(): void {
    const ct = this.cameraObject.getTransform()
    const cam = ct.getWorldPosition()
    const f = ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const rt = this.worldRoot.getTransform()
    const d = REPLAY_LOOK_AT.sub(REPLAY_VIEW)
    const yaw = Math.atan2(f.x, f.z) - Math.atan2(d.x, d.z)
    rt.setWorldRotation(quat.angleAxis(yaw, vec3.up()))
    const at = rt.getWorldTransform().multiplyPoint(new vec3(REPLAY_VIEW.x, this.floorY, REPLAY_VIEW.z))
    const p = rt.getWorldPosition()
    rt.setWorldPosition(new vec3(p.x + cam.x - at.x, p.y, p.z + cam.z - at.z))
  }

  /** True while you stand at the replay view (during and right after a replay; for tests). */
  get atReplayView(): boolean {
    const u = this.userLocalPosition()
    return Math.abs(u.x - REPLAY_VIEW.x) < 1 && Math.abs(u.z - REPLAY_VIEW.z) < 1
  }

  /** Forget all runs (LEAF hygiene). */
  resetSession(): void {
    if (this.replay) this.stopReplay()
    this.endPrep()
    this.rack.reset()
    this.recorder.clear()
    this.trails.clear()
    this.lastSummaries = []
    this.lastRatio = null
    this.notes.clear()
    this.notesUI.refresh()
    this.runModes = []
    this.finish.hide()
    this.retry("learn", false) // LEAF hygiene: no Prep, the doctor may cue right away
    this.runNumber = 0
  }

  /** First time the user doubles their distance from the patient during a beam. */
  private updateToast(user: vec3): void {
    if (this.toastShown || !this.state.beamOn) return
    const d = Math.sqrt((user.x - ISO_X) * (user.x - ISO_X) + (user.z - ISO_Z) * (user.z - ISO_Z))
    this.beamMinDist = Math.min(this.beamMinDist, d)
    if (this.beamMinDist <= 120 && d >= 2 * this.beamMinDist) {
      this.toastShown = true
      this.hud.showToast(TOAST_TEXT, 3)
    }
  }

  private setColliderDebugAll(root: SceneObject): void {
    const c = root.getComponent("Physics.ColliderComponent") as ColliderComponent
    if (c) c.debugDrawEnabled = true
    for (let i = 0; i < root.getChildrenCount(); i++) this.setColliderDebugAll(root.getChild(i))
  }
}

