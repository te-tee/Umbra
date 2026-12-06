/**
 * UmbraHudUI.ts — every piece of world-space text (Hard Rule 3: text only in *UI.ts).
 *  - doctor caption ("“Cine!”"), beside the cardiologist on a dark chip (R1: subtitles for his voice)
 *  - ceiling monitor beam state ("CINE" / "LAO 30°"), on the monitor screen
 *  - patient caption ("Can you stay with me?"), over the patient's head
 *  - countdown ("RAO cine in 3…"), over the near table edge
 *  - toast ("2× distance ≈ ¼ dose"), in front of the user, lazily following
 *  - isodose line labels ("2×", "4×")
 *  - "Lead glass" on the rolling shield's window sill
 *  - the fixed "Teaching model, not a dosimeter" label, small and low in view
 *  - fixed wall signs (R1 lab room: "X-RAY IN USE" above the door)
 * Light text only (additive display). World labels yaw-billboard to the user.
 */

import { AMBER_TEXT as AMBER, PANEL, TEXT as WHITE, panelMaterial } from "./CardUI"
import { ColorMesh } from "./MeshKit"

/** R2: the label doubles as the panel footer (ui-system.md §4). */
export const TEACHING_LABEL = "Teaching model, not a dosimeter · All people fictional"
/** Teaching label offset from the head, cm (camera frame): low in view, ~1 m out. */
const TEACHING_OFFSET = new vec3(0, -29, -100)
/** Teaching label scale: full under a card, smaller during the run (Phyo play-test: it was too big over the room). */
const TEACHING_SCALE = 2.6
const TEACHING_RUN_SCALE = 1.6
const TEACHING_RUN_OFFSET = new vec3(0, -31, -100)

class Label {
  readonly obj: SceneObject
  readonly text: Text
  hideAt: number = -1
  private back: SceneObject | null = null
  private charHalfW: number = 0

  /** worldScale: world-space Text is tiny at scale 1 (~4 cm wide label); scale up to readable size. */
  constructor(parent: SceneObject, name: string, size: number, worldScale: number) {
    this.obj = global.scene.createSceneObject(name)
    this.obj.setParent(parent)
    this.obj.getTransform().setLocalScale(new vec3(worldScale, worldScale, worldScale))
    this.text = this.obj.createComponent("Component.Text") as Text
    this.text.size = size
    this.text.textFill.color = WHITE
    this.obj.enabled = false
  }

  /**
   * Dark glass chip behind the text, drawn on top of the room, so a caption reads
   * over white walls and bright models. Width follows the text length.
   */
  withBacking(material: Material, charHalfW: number, halfH: number): Label {
    const pill = new ColorMesh()
    pill.addRoundedRect(0, 0, -0.05, 1, halfH, 0.25, PANEL)
    this.back = pill.build(this.obj, this.obj.name + "Backing", panelMaterial(material))
    ;(this.back.getComponent("Component.RenderMeshVisual") as RenderMeshVisual).renderOrder = 205
    this.text.depthTest = false
    this.text.renderOrder = 206
    this.charHalfW = charHalfW
    return this
  }

  show(s: string, color: vec4, seconds: number = -1): void {
    this.text.text = s
    this.text.textFill.color = color
    this.obj.enabled = true
    this.hideAt = seconds > 0 ? getTime() + seconds : -1
    if (this.back) {
      const longest = s.split("\n").reduce((m, line) => Math.max(m, line.length), 0)
      this.back.getTransform().setLocalScale(new vec3(longest * this.charHalfW + 0.9, 1, 1))
    }
  }

  hide(): void {
    this.obj.enabled = false
    this.hideAt = -1
  }

  faceUser(user: vec3): void {
    const p = this.obj.getTransform().getWorldPosition()
    const yaw = Math.atan2(user.x - p.x, user.z - p.z)
    this.obj.getTransform().setWorldRotation(quat.angleAxis(yaw, vec3.up()))
  }
}

export class UmbraHudUI {
  private root: SceneObject
  private doctor: Label
  private monitor: Label
  private monitorShown: string = ""
  private caption: Label
  private countdown: Label
  private toast: Label
  private toastPos: vec3 | null = null
  private teaching: Label
  private isodose: Label[]

  constructor(parent: SceneObject, material: Material, floorY: number, doctorPos: vec3, monitorPos: vec3, captionPos: vec3, countdownPos: vec3) {
    this.root = global.scene.createSceneObject("Hud")
    this.root.setParent(parent)
    // Beside the doctor's head toward the nurse (not over the monitors), on a chip.
    this.doctor = new Label(this.root, "DoctorCaption", 36, 4).withBacking(material, 0.23, 1.15)
    this.doctor.obj.getTransform().setLocalPosition(doctorPos.add(new vec3(12, 30, 25)))
    this.monitor = new Label(this.root, "MonitorLabel", 64, 3.4)
    this.monitor.obj.getTransform().setLocalPosition(monitorPos)
    this.caption = new Label(this.root, "PatientCaption", 36, 4).withBacking(material, 0.23, 1.15)
    this.caption.obj.getTransform().setLocalPosition(captionPos)
    this.countdown = new Label(this.root, "Countdown", 64, 7)
    this.countdown.obj.getTransform().setLocalPosition(countdownPos)
    this.toast = new Label(this.root, "Toast", 44, 5)
    this.teaching = new Label(this.root, "TeachingLabel", 30, TEACHING_SCALE)
    this.teaching.text.depthTest = false
    this.teaching.text.renderOrder = 200
    this.teaching.show(TEACHING_LABEL, WHITE)
    const pill = new ColorMesh()
    pill.addRoundedRect(0, 0, -0.05, 11.2, 0.9, 0.8, PANEL) // label-local units (scale 2.6)
    const backing = pill.build(this.teaching.obj, "TeachingBacking", panelMaterial(material))
    ;(backing.getComponent("Component.RenderMeshVisual") as RenderMeshVisual).renderOrder = 199
    this.isodose = ["2×", "4×"].map((s, i) => {
      const l = new Label(this.root, "IsodoseLabel" + i, 48, 6)
      l.text.text = s
      return l
    })
  }

  /** Fixed sign in the room (not billboarded): text faces +z rotated by yawDeg about Y. */
  placeSign(name: string, s: string, local: vec3, yawDeg: number): void {
    const l = new Label(this.root, name, 40, 3)
    const t = l.obj.getTransform()
    t.setLocalPosition(local)
    t.setLocalRotation(quat.angleAxis((yawDeg * Math.PI) / 180, vec3.up()))
    l.show(s, WHITE)
  }

  /** Subtitle for the doctor's spoken cue. */
  showDoctorLine(s: string, seconds: number): void {
    this.doctor.show(s, WHITE, seconds)
  }

  get doctorLineVisible(): boolean {
    return this.doctor.obj.enabled
  }

  /** Beam state on the ceiling monitors: amber while the beam is on, grey when off. */
  setMonitor(s: string, beamOn: boolean): void {
    if (s === this.monitorShown && this.monitor.obj.enabled) return
    this.monitorShown = s
    this.monitor.show(s, beamOn ? AMBER : WHITE)
  }

  get monitorText(): string {
    return this.monitor.obj.enabled ? this.monitor.text.text : ""
  }

  showCaption(s: string, seconds: number): void {
    this.caption.show(s, WHITE, seconds)
  }

  setCountdown(secondsLeft: number, label: string): void {
    if (secondsLeft <= 0) {
      this.countdown.hide()
      return
    }
    this.countdown.show(label + " in " + Math.ceil(secondsLeft) + "…", AMBER)
  }

  showToast(s: string, seconds: number): void {
    this.toast.show(s, WHITE, seconds)
    this.toastPos = null
  }

  get toastVisible(): boolean {
    return this.toast.obj.enabled
  }

  /** Fixed label under the shield's window, on the nurse's side (panel -Z). */
  labelShield(panel: SceneObject, sillHeight: number): void {
    const l = new Label(panel, "LeadGlassLabel", 36, 4.5)
    const t = l.obj.getTransform()
    t.setLocalPosition(new vec3(0, sillHeight - 9, -3))
    t.setLocalRotation(quat.angleAxis(Math.PI, vec3.up()))
    l.show("Lead glass", WHITE)
  }

  get teachingVisible(): boolean {
    return this.teaching.obj.enabled && this.teaching.text.text === TEACHING_LABEL
  }

  /** Place a "2×" / "4×" label at a floor point (world-root frame), or hide it. */
  setIsodoseLabel(index: number, local: vec3 | null): void {
    const l = this.isodose[index]
    l.obj.enabled = local !== null
    if (local) l.obj.getTransform().setLocalPosition(local)
  }

  /**
   * Keep the teaching label fixed low in the user's view. While a card is open
   * it sits just under that card instead, so the two never overlap.
   */
  followHead(cameraWorld: vec3, cameraRotation: quat, openCard: SceneObject | null = null, cardHalfH: number = 0, running: boolean = false): void {
    const t = this.teaching.obj.getTransform()
    const k = running && !openCard ? TEACHING_RUN_SCALE : TEACHING_SCALE
    t.setLocalScale(new vec3(k, k, k))
    if (openCard) {
      const c = openCard.getTransform()
      t.setWorldPosition(c.getWorldTransform().multiplyPoint(new vec3(0, -cardHalfH - 4, 1)))
      t.setWorldRotation(c.getWorldRotation())
      return
    }
    t.setWorldPosition(cameraWorld.add(cameraRotation.multiplyVec3(running ? TEACHING_RUN_OFFSET : TEACHING_OFFSET)))
    t.setWorldRotation(cameraRotation)
  }

  /** userWorld/userForward from the camera. Call every frame. */
  update(userWorld: vec3, userForward: vec3): void {
    const now = getTime()
    for (const l of [this.doctor, this.caption, this.countdown, this.toast]) {
      if (l.hideAt > 0 && now >= l.hideAt) l.hide()
    }
    if (this.toast.obj.enabled) {
      const flat = new vec3(userForward.x, 0, userForward.z).normalize()
      const target = userWorld.add(flat.uniformScale(90)).add(new vec3(0, -25, 0))
      this.toastPos = this.toastPos ? vec3.lerp(this.toastPos, target, 0.08) : target
      this.toast.obj.getTransform().setWorldPosition(this.toastPos)
    }
    for (const l of [this.doctor, this.caption, this.countdown, this.toast, ...this.isodose]) {
      if (l.obj.enabled) l.faceUser(userWorld)
    }
  }
}
