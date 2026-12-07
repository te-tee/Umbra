/**
 * ReplayUI.ts — R4: the small strip shown during a replay. It follows your head lazily
 * at the top-left of view, where the coach card sits during a run (the coach is hidden
 * while replaying), so the replayed nurse stays in clear view. Label ("Replay · Run 2 · 0:12 / 0:48"), a progress bar
 * (RIM, not cyan: it isn't pressable) and two equal buttons: Speed 1×/2× · Stop.
 * Must not: run the replay (main owns the player; this only shows it).
 */
import { BTN_HH, CARD_INSET, Card, CardButton, ORDER_CHIP, RIM, RIM_SOFT, TEXT_DIM, TYPE, setOrder } from "./CardUI"
import { ColorMesh } from "./MeshKit"

const HW = 24
const HH = 10
const BAR_HW = HW - CARD_INSET - 1
const BAR_Y = 2.5
const BAR_HH = 0.45
/** Two equal buttons with the card inset at the sides and between them. */
const BTN_HW = (2 * HW - 3 * CARD_INSET) / 4
/** Same corner and scale as the coach card (CoachUI): camera-frame offset of the card centre, ~75 cm out. */
const OFFSET = new vec3(-13, 12 - HH * 0.32, -75)
const PANEL_SCALE = 0.32
const FOLLOW = 0.12

export class ReplayUI {
  readonly card: Card
  private label: Text
  private speedButton: CardButton
  private speedLabel: Text | null = null
  private stopButton: CardButton
  private fill: ColorMesh
  private onSpeed: () => void
  private onStop: () => void
  lastLabel: string = ""
  private pos: vec3 | null = null

  constructor(parent: SceneObject, material: Material, onSpeed: () => void, onStop: () => void) {
    this.onSpeed = onSpeed
    this.onStop = onStop
    this.card = new Card(parent, "Replay", material, HW, HH)
    this.label = this.card.text("ReplayLabel", TYPE.label, new vec3(0, 6.5, 1), "", TEXT_DIM)
    const track = new ColorMesh()
    track.addRoundedRect(0, BAR_Y, 0.6, BAR_HW, BAR_HH, BAR_HH, RIM_SOFT)
    setOrder(track.build(this.card.node, "ReplayTrack", this.card.material), ORDER_CHIP)
    this.fill = new ColorMesh()
    for (const [x, y] of [[-BAR_HW, BAR_Y - BAR_HH], [-BAR_HW, BAR_Y + BAR_HH], [-BAR_HW, BAR_Y + BAR_HH], [-BAR_HW, BAR_Y - BAR_HH]]) this.fill.addVertex(x, y, 0.8, 0, 0, 1, RIM)
    this.fill.addTri(0, 2, 1)
    this.fill.addTri(0, 3, 2)
    setOrder(this.fill.build(this.card.node, "ReplayFill", this.card.material), ORDER_CHIP + 1)
    const by = this.card.bottomY
    const bx = CARD_INSET / 2 + BTN_HW
    this.speedButton = this.card.button("ReplaySpeedButton", "Speed 1×", new vec3(-bx, by, 1), BTN_HW, BTN_HH, false)
    this.stopButton = this.card.button("ReplayStopButton", "Stop", new vec3(bx, by, 1), BTN_HW, BTN_HH)
  }

  /** Subscribe from OnStartEvent, then hide. */
  bind(): void {
    this.speedButton.bind(() => {
      if (this.card.visible) this.onSpeed()
    })
    this.stopButton.bind(() => {
      if (this.card.visible) this.onStop()
    })
    this.card.hide()
  }

  get visible(): boolean {
    return this.card.visible
  }

  /** Show at the top-left of view (snaps there, then follows lazily). */
  open(cameraWorld: vec3, cameraRotation: quat): void {
    this.pos = null
    this.card.root.getTransform().setLocalScale(new vec3(PANEL_SCALE, PANEL_SCALE, PANEL_SCALE))
    this.card.reveal()
    this.follow(cameraWorld, cameraRotation)
  }

  /** Call every frame while open. */
  follow(cameraWorld: vec3, cameraRotation: quat): void {
    const target = cameraWorld.add(cameraRotation.multiplyVec3(OFFSET))
    this.pos = this.pos ? vec3.lerp(this.pos, target, FOLLOW) : target
    const t = this.card.root.getTransform()
    t.setWorldPosition(this.pos)
    t.setWorldRotation(cameraRotation)
  }

  hide(): void {
    this.card.hide()
  }

  set(label: string, progress: number, speed: number): void {
    if (label !== this.lastLabel) {
      this.lastLabel = label
      this.label.text = label
    }
    const x = -BAR_HW + 2 * BAR_HW * Math.max(0, Math.min(1, progress))
    this.fill.setPosition(2, x, BAR_Y + BAR_HH, 0.8)
    this.fill.setPosition(3, x, BAR_Y - BAR_HH, 0.8)
    this.fill.commit()
    if (!this.speedLabel) this.speedLabel = findText(this.card.node, "ReplaySpeedButtonLabel")
    if (this.speedLabel) this.speedLabel.text = "Speed " + speed + "×"
  }
}

function findText(root: SceneObject, name: string): Text | null {
  for (let i = 0; i < root.getChildrenCount(); i++) {
    const c = root.getChild(i)
    if (c.name === name) return c.getComponent("Component.Text") as Text
    const r = findText(c, name)
    if (r) return r
  }
  return null
}
