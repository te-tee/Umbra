/**
 * UmbraHudUI.ts — every piece of world-space text (Hard Rule 3: text only in *UI.ts).
 *  - pedal label ("Next: Fluoro"), on the pedal
 *  - patient caption ("Can you stay with me?"), over the patient's head
 *  - countdown ("RAO cine in 3…"), over the near table edge
 *  - toast ("2× distance ≈ ¼ dose"), in front of the user, lazily following
 * Light text only (additive display). Each label yaw-billboards to the user.
 * M5 swaps these for UIKit cards.
 */

const WHITE = new vec4(0.95, 0.97, 1.0, 1)
const CYAN = new vec4(0.2, 0.9, 1.0, 1)
const GREY = new vec4(0.6, 0.62, 0.66, 1)
const AMBER = new vec4(1.0, 0.75, 0.3, 1)

class Label {
  readonly obj: SceneObject
  readonly text: Text
  hideAt: number = -1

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

  show(s: string, color: vec4, seconds: number = -1): void {
    this.text.text = s
    this.text.textFill.color = color
    this.obj.enabled = true
    this.hideAt = seconds > 0 ? getTime() + seconds : -1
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
  private pedal: Label
  private caption: Label
  private countdown: Label
  private toast: Label
  private toastPos: vec3 | null = null

  constructor(parent: SceneObject, floorY: number, pedalPos: vec3, captionPos: vec3, countdownPos: vec3) {
    this.root = global.scene.createSceneObject("Hud")
    this.root.setParent(parent)
    this.pedal = new Label(this.root, "PedalLabel", 40, 6)
    this.pedal.obj.getTransform().setLocalPosition(pedalPos.add(new vec3(0, 20, 0)))
    this.caption = new Label(this.root, "PatientCaption", 44, 7)
    this.caption.obj.getTransform().setLocalPosition(captionPos)
    this.countdown = new Label(this.root, "Countdown", 64, 7)
    this.countdown.obj.getTransform().setLocalPosition(countdownPos)
    this.toast = new Label(this.root, "Toast", 44, 5)
  }

  setPedal(label: string, ready: boolean): void {
    this.pedal.show(label, ready ? CYAN : GREY)
  }

  hidePedal(): void {
    this.pedal.hide()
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

  /** userWorld/userForward from the camera. Call every frame. */
  update(userWorld: vec3, userForward: vec3): void {
    const now = getTime()
    for (const l of [this.pedal, this.caption, this.countdown, this.toast]) {
      if (l.hideAt > 0 && now >= l.hideAt) l.hide()
    }
    if (this.toast.obj.enabled) {
      const flat = new vec3(userForward.x, 0, userForward.z).normalize()
      const target = userWorld.add(flat.uniformScale(90)).add(new vec3(0, -25, 0))
      this.toastPos = this.toastPos ? vec3.lerp(this.toastPos, target, 0.08) : target
      this.toast.obj.getTransform().setWorldPosition(this.toastPos)
    }
    for (const l of [this.pedal, this.caption, this.countdown, this.toast]) {
      if (l.obj.enabled) l.faceUser(userWorld)
    }
  }
}
