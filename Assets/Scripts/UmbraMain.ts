/**
 * UmbraMain.ts — entry point. Builds the world root and runs the case:
 * pedal -> timeline (Fluoro -> LAO -> RAO cine) -> field / ring / ticks;
 * patient asks at LAO, hand can be taken, shield casts its shadow via dose().
 * M4: the trail is recorded from the first pedal tap; at case end the debrief
 * (trails + card) shows; Retry resets the case and records the next run.
 * M6: shadow edge while the beam is on; debrief tells the hand-in-shadow time.
 * M5: intro card gates the first pedal; isodose lines; sources card; generated
 * room models; fixed teaching-model label.
 * Inputs: cameraObject, vertexMaterial; optional voice clips and model prefabs.
 * Must not: compute dose (Dose.ts) or move the camera (move worldRoot instead).
 */
import { CASE_STEPS, CaseState } from "./CaseState"
import { CueArrow } from "./CueArrow"
import { RunSummary, TrailRecorder, doseRatio, summarize } from "./Debrief"
import { DebriefUI } from "./DebriefUI"
import { IntroUI } from "./IntroUI"
import { IsodoseLines } from "./IsodoseLines"
import { ShadowEdge } from "./ShadowEdge"
import { SourcesUI } from "./SourcesUI"
import { ISO_X, ISO_Z, doseLevel } from "./Dose"
import { FloorField } from "./FloorField"
import { FootRing } from "./FootRing"
import { PatientHand } from "./PatientHand"
import { Pedal } from "./Pedal"
import { Room } from "./Room"
import { LEAD_TOP, Shield } from "./Shield"
import { TrailView } from "./TrailView"
import { UmbraAudio } from "./UmbraAudio"
import { UmbraHudUI } from "./UmbraHudUI"

const PATIENT_ASKS_AT_STEP = 1 // LAO
const TOAST_TEXT = "2× the distance ≈ ¼ the dose"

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

  @input
  @allowUndefined
  cArmModel!: ObjectPrefab

  @input
  debugColliders: boolean = false

  readonly state: CaseState = new CaseState()
  worldRoot!: SceneObject
  room!: Room
  field!: FloorField
  ring!: FootRing
  pedal!: Pedal
  shield!: Shield
  hand!: PatientHand
  arrow!: CueArrow
  hud!: UmbraHudUI
  audio!: UmbraAudio
  readonly recorder: TrailRecorder = new TrailRecorder()
  trails!: TrailView
  debrief!: DebriefUI
  intro!: IntroUI
  sources!: SourcesUI
  isodose!: IsodoseLines
  shadowEdge!: ShadowEdge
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
    const pedalPos = new vec3(45, f + 95, -105)
    this.room = new Room(this.worldRoot, mat, additive, f, {
      table: this.tableModel || null,
      patient: this.patientModel || null,
      operator: this.operatorModel || null,
      cArm: this.cArmModel || null,
    })
    this.field = new FloorField(this.worldRoot, additive, f)
    this.isodose = new IsodoseLines(this.worldRoot, additive, f)
    this.shadowEdge = new ShadowEdge(this.worldRoot, additive, f)
    this.ring = new FootRing(this.worldRoot, mat, f)
    this.pedal = new Pedal(this.worldRoot, mat, pedalPos, () => this.onPedal())
    this.shield = new Shield(this.worldRoot, mat, additive, f, 95, -60)
    this.hand = new PatientHand(this.worldRoot, mat, additive, f, () => this.onHandTaken(), () => {})
    this.arrow = new CueArrow(this.worldRoot, mat)
    this.hud = new UmbraHudUI(this.worldRoot, mat, f, pedalPos, new vec3(-85, f + 150, ISO_Z + 10), new vec3(ISO_X, f + 185, -125))
    this.hud.labelShield(this.shield.panel, LEAD_TOP)
    this.trails = new TrailView(this.worldRoot, additive, f)
    this.debrief = new DebriefUI(this.worldRoot, mat, () => this.retry(), () => this.openSources())
    this.sources = new SourcesUI(this.worldRoot, mat, () => this.closeSources())
    this.intro = new IntroUI(this.worldRoot, mat, () => this.startCase())
    this.audio = new UmbraAudio(this.worldRoot, this.room.cArmPivot, this.voiceStayClip || null, this.voiceThanksClip || null)

    this.state.shields = [this.shield.segment]
    this.room.setTubeAngle(this.state.tubeAngleDeg)

    if (this.debugColliders) this.setColliderDebugAll(this.worldRoot)
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
    this.ready = true
  }

  private onStart(): void {
    if (!this.ready) return
    this.pedal.bind()
    this.hand.bind()
    this.debrief.bind()
    this.sources.bind()
    this.intro.bind()
    this.placeIntro()
    this.pedal.sceneObject.enabled = false
    this.hud.hidePedal()
  }

  private placeIntro(): void {
    const ct = this.cameraObject.getTransform()
    this.intro.card.showInFront(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
  }

  /** Start button: hide the intro and offer the first pedal step. */
  startCase(): void {
    if (this.started) return
    this.started = true
    this.intro.card.hide()
    this.pedal.sceneObject.enabled = true
    this.refreshPedal()
  }

  private openSources(): void {
    this.debrief.hide()
    const ct = this.cameraObject.getTransform()
    this.sources.card.showInFront(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
  }

  private closeSources(): void {
    this.sources.card.hide()
    this.debrief.reopen()
  }

  /** Pedal tap: run the next step (ignored unless ready). */
  onPedal(): void {
    if (!this.started) return
    if (this.state.phase === "ready" && this.state.stepIndex === 0 && !this.recorder.isRecording) this.recorder.start()
    if (!this.state.pressPedal()) return
    this.room.swingTo(this.state.step.angleDeg)
    if (this.state.phase === "countdown") this.audio.playServo()
    else this.onBeamStart()
    this.refreshPedal()
  }

  private onBeamStart(): void {
    this.beamMinDist = 1e9
    if (this.state.stepIndex === PATIENT_ASKS_AT_STEP) {
      this.hud.showCaption("“Can you stay with me?”", 4)
      this.audio.playStay()
      this.hand.activate()
    }
  }

  private onHandTaken(): void {
    this.hud.showCaption("“Thank you.”", 2.5)
    this.audio.playThanks()
  }

  private refreshPedal(): void {
    if (this.state.phase === "done") {
      this.hud.setPedal("Case complete", false)
    } else {
      const next = this.state.phase === "ready" ? this.state.step : CASE_STEPS[Math.min(this.state.stepIndex + 1, CASE_STEPS.length - 1)]
      this.hud.setPedal("Next: " + next.label, this.state.pedalReady)
    }
    this.pedal.setReady(this.state.pedalReady)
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
    if (ev === "beamStart") this.onBeamStart()
    if (ev === "beamEnd") this.audio.playChime()
    if (ev) this.refreshPedal()
    if (ev === "caseEnd") this.showDebrief()

    this.room.update(dt)
    this.shield.update()
    const user = this.userLocalPosition()
    this.hand.update(user, dt)
    this.recorder.tick(dt, user.x, user.z, this.state, this.hand.holding)
    this.field.update(dt, this.state, this.state.beamElapsed)
    this.isodose.update(dt, this.state, this.state.beamElapsed)
    this.shadowEdge.update(dt, this.state, this.state.beamElapsed)
    for (let i = 0; i < 2; i++) this.hud.setIsodoseLabel(i, this.isodose.labelPoint(i))
    this.ring.update(user, this.state)
    this.audio.setDoseLevel(doseLevel(this.ring.currentDose), this.state.beamOn)

    const counting = this.state.phase === "countdown"
    this.hud.setCountdown(counting ? this.state.countdownLeft : 0, this.state.step.label)
    this.arrow.update(counting || this.room.isSwinging, this.cameraObject, this.room.cArmPivot.getTransform().getWorldPosition())
    this.updateToast(user)

    const ct = this.cameraObject.getTransform()
    this.hud.update(ct.getWorldPosition(), ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)))
    const card = [this.intro.card, this.debrief.card, this.sources.card].find((c) => c.visible)
    this.hud.followHead(ct.getWorldPosition(), ct.getWorldRotation(), card ? card.root : null, card ? card.halfH : 0)

    // The head pose settles just after start: re-place the intro once.
    this.sinceStart += dt
    if (!this.introPlaced && this.sinceStart > 0.5) {
      this.introPlaced = true
      if (!this.started) this.placeIntro()
    }
  }

  /** Case over: freeze the trail, draw first + latest runs, show the card. */
  showDebrief(): void {
    this.recorder.stop()
    const runs = this.recorder.runs
    if (runs.length === 0) return
    const first = summarize(runs[0])
    const latest = summarize(runs[runs.length - 1])
    this.lastSummaries = runs.length > 1 ? [first, latest] : [first]
    this.lastRatio = runs.length > 1 ? doseRatio(first, latest) : null
    this.trails.show(runs)
    this.pedal.sceneObject.enabled = false
    this.hud.hidePedal()
    this.hand.reset()
    const ct = this.cameraObject.getTransform()
    this.debrief.show(
      {
        runIndex: runs.length - 1,
        redSeconds: latest.redSeconds,
        handSeconds: latest.handSeconds,
        handShadowSeconds: latest.handShadowSeconds,
        biggest: latest.biggest,
        ratio: this.lastRatio,
      },
      ct.getWorldPosition(),
      ct.getWorldRotation().multiplyVec3(new vec3(0, 0, -1)),
    )
  }

  /** Retry: back to step 1; past runs are kept for the next debrief. */
  retry(): void {
    this.debrief.hide()
    this.sources.card.hide()
    this.trails.hide()
    this.state.reset()
    this.room.swingTo(this.state.tubeAngleDeg)
    this.hand.reset()
    this.pedal.sceneObject.enabled = this.started
    if (this.started) this.refreshPedal()
  }

  /** Forget all runs (LEAF hygiene). */
  resetSession(): void {
    this.recorder.clear()
    this.trails.clear()
    this.lastSummaries = []
    this.lastRatio = null
    this.retry()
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

