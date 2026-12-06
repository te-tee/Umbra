/**
 * CoachUI.ts — the one card that travels with you (R2 play-test: the bedside rail
 * panel was too small from where nurses actually stand). It lazily follows your
 * head at the upper-left of view (clear of the floor field and the table):
 *   status   phase stepper · beam chip · your chip (covered / low / exposed, from youChip())
 *   coach    title + one instruction, only when the coach has something to say
 * Turns magenta and pulses (2 Hz) for the exposure warning. Hidden before Start,
 * after the case and while a floating card is open. Wording lives here.
 * N1: the run notes strip (NotesUI.RunNotesStrip) is a child of this card, above its top edge.
 */
import { CoachAdvice, CoachId } from "./Coach"
import { CLEAR, Chip, GLASS_RAISED, RIM, RIM_SOFT, RIM_W, StepDots, TEXT, TEXT_SCALE, TYPE, glassSlab, panelMaterial, setOrder } from "./CardUI"
import { YouChip } from "./Dose"
import { AMBER, ColorMesh, MAGENTA, RGBA, lerpColor } from "./MeshKit"

/** The case steps the coach card can show (it is hidden at the debrief, so no Debrief dot). */
export const PHASES = ["Prep", "Fluoro", "LAO cine", "RAO cine"]
export type BeamChip = "off" | "fluoro" | "cine" | "countdown"

export interface StatusView {
  /** 0..3 into PHASES. */
  phase: number
  beam: BeamChip
  countdownLeft: number
  you: YouChip
}

export function youChipText(y: YouChip): string {
  return y.state === "covered" ? "You: covered" : y.state === "exposed" ? "You: exposed" : y.state === "low" ? "You: low" : "You: ready"
}

export function beamChipText(b: BeamChip, countdownLeft: number): string {
  return b === "fluoro" ? "Fluoro" : b === "cine" ? "Cine" : b === "countdown" ? "Cine in " + Math.ceil(countdownLeft) : "Beam off"
}

/** Exposed fill: amber -> magenta with the dose level, dimmed a little so off-white text still reads. */
function exposedFill(level: number): RGBA {
  const c = lerpColor(AMBER, MAGENTA, level)
  return [c[0] * 0.78, c[1] * 0.78, c[2] * 0.78, 0.92]
}

const HALF_W = 19
/** Card-local layout, top edge at y = 0 (the card grows downward when the coach speaks). */
const STATUS_HH = 7.5
const FULL_HH = 13.5
const STEPS_Y = -3.2
const CHIPS_Y = -11
const TITLE_Y = -18.6
const BODY_Y = -23.2
/** Camera-frame offset (cm) of the card's top centre: top-left corner, ~75 cm out (play-test: smaller and further into the corner). */
const OFFSET = new vec3(-13, 12, -75)
/** Whole card scale: ~12 cm wide in the world (N1: smaller and lower, the notes strip opens above it). */
const PANEL_SCALE = 0.32
const FOLLOW = 0.12
const WARN_FILL: RGBA = [MAGENTA[0] * 0.7, MAGENTA[1] * 0.7, MAGENTA[2] * 0.7, 0.95]
const ORDER = 90
/** Exposure-warning pulse rate, Hz. */
const WARN_HZ = 2

/** Title + body for each advice (body lines kept short for the narrow panel). */
export function coachWords(a: CoachAdvice): { title: string; body: string } {
  const plural = a.steps === 1 ? "" : "s"
  const words: Record<CoachId, { title: string; body: string }> = {
    none: { title: "", body: "" },
    warnStepBack: { title: "Direct scatter!", body: `Step back ${a.steps} step${plural},\nor get behind the shield.` },
    warnShield: { title: "Direct scatter!", body: "Pull the shield between\nyou and the patient." },
    beamLetGo: { title: "Beam on: let go", body: "Step behind the shield.\nTalk to them from there." },
    beforeBeam: { title: "Beam coming", body: "Scatter comes off the patient.\nStand back or behind the shield." },
    letGoCountdown: { title: "Cine coming", body: "Let go, step behind\nthe shield." },
    cineCountdown: { title: "Cine on your side", body: "The tube swung to your side.\nLet go, shield up before it fires." },
    armSwinging: { title: "C-arm moving", body: "The hot side follows the tube.\nCheck where you stand." },
    comfortNow: { title: "The patient needs you", body: "Good: comfort them now,\nbetween runs. Take the hand." },
    goodComfort: { title: "Good", body: "Stay with them. Let go\nat the next countdown." },
    keepBack: { title: "Keep your distance", body: "The tube is on your side.\nStay back or behind the shield." },
    goodShadow: { title: "Good", body: "You're in the\nshield's shadow." },
    lowHere: { title: "Low scatter here", body: "Talk to them from here;\ncomfort them when it's off." },
    gownUp: { title: "Gown up first", body: "Tap your gear on the rack\nto your left, then Ready." },
  }
  return words[a.id]
}

export class CoachUI {
  readonly root: SceneObject
  private statusSlab: SceneObject
  private fullSlab: SceneObject
  private warnBacking: SceneObject
  private divider: SceneObject
  private steps: StepDots
  private beamChip: Chip
  private youChip: Chip
  private title: Text
  private body: Text
  private pos: vec3 | null = null
  private pulse: number = 0
  private beamPulse: number = 0
  /** Last advice shown (for tests). */
  shown: CoachAdvice | null = null
  /** Last "you" chip text (for tests). */
  youText: string = ""

  constructor(parent: SceneObject, base: Material) {
    const mat = panelMaterial(base)
    this.root = global.scene.createSceneObject("CoachPanel")
    this.root.setParent(parent)
    this.root.getTransform().setLocalScale(new vec3(PANEL_SCALE, PANEL_SCALE, PANEL_SCALE))
    this.statusSlab = glassSlab(this.root, "CoachStatusBacking", mat, 0, -STATUS_HH, HALF_W, STATUS_HH, ORDER)
    this.fullSlab = glassSlab(this.root, "CoachBacking", mat, 0, -FULL_HH, HALF_W, FULL_HH, ORDER)
    const warn = new ColorMesh()
    warn.addRoundedRect(0, -FULL_HH, 0.05, HALF_W, FULL_HH, 5, WARN_FILL)
    warn.addRoundedBorder(0, -FULL_HH, 0.15, HALF_W, FULL_HH, 5, RIM_W, RIM)
    this.warnBacking = warn.build(this.root, "CoachWarnBacking", mat)
    setOrder(this.warnBacking, ORDER + 1)
    const div = new ColorMesh()
    div.addRoundedRect(0, -STATUS_HH * 2, 0.1, HALF_W - 3, 0.12, 0.1, RIM_SOFT)
    this.divider = div.build(this.root, "CoachDivider", mat)
    setOrder(this.divider, ORDER + 2)

    this.steps = new StepDots(this.root, mat, "CoachSteps", new vec3(0, STEPS_Y, 0), PHASES, 6.5, false)
    this.beamChip = new Chip(this.root, mat, "CoachBeamChip", new vec3(-9, CHIPS_Y, 0), 8, true)
    this.youChip = new Chip(this.root, mat, "CoachYouChip", new vec3(9, CHIPS_Y, 0), 8.5)
    this.title = this.text("CoachTitle", TYPE.chip, new vec3(0, TITLE_Y, 0.3))
    this.body = this.text("CoachBody", TYPE.label, new vec3(0, BODY_Y, 0.3))
    this.root.enabled = false
  }

  private text(name: string, size: number, pos: vec3): Text {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.root)
    o.getTransform().setLocalPosition(pos)
    o.getTransform().setLocalScale(new vec3(TEXT_SCALE, TEXT_SCALE, TEXT_SCALE))
    const t = o.createComponent("Component.Text") as Text
    t.size = size
    t.textFill.color = TEXT
    t.depthTest = false
    t.renderOrder = ORDER + 5
    return t
  }

  get visible(): boolean {
    return this.root.enabled
  }

  get titleText(): string {
    return this.root.enabled && this.title.getSceneObject().enabled ? this.title.text : ""
  }

  get phaseIndex(): number {
    return this.steps.activeIndex
  }

  /** Show status (+ advice when there is any) and follow the head lazily; hide when !show. */
  update(a: CoachAdvice, s: StatusView, show: boolean, cameraWorld: vec3, cameraRotation: quat, dt: number): void {
    this.shown = a
    if (!show) {
      this.root.enabled = false
      this.pos = null
      return
    }
    this.root.enabled = true

    this.steps.setActive(s.phase)
    this.beamPulse = s.beam === "fluoro" || s.beam === "cine" ? this.beamPulse + dt : 0
    const k = 0.8 + 0.2 * Math.cos(this.beamPulse * Math.PI * 2) // 1 Hz beam-on pulse
    const dot: RGBA = s.beam === "off" ? CLEAR : [AMBER[0] * k, AMBER[1] * k, AMBER[2] * k, 1]
    this.beamChip.set(beamChipText(s.beam, s.countdownLeft), s.beam === "off" ? CLEAR : GLASS_RAISED, dot)
    this.youText = youChipText(s.you)
    this.youChip.set(this.youText, s.you.state === "exposed" ? exposedFill(s.you.level) : CLEAR)

    const speaking = a.id !== "none"
    this.statusSlab.enabled = !speaking
    this.fullSlab.enabled = speaking
    this.divider.enabled = speaking
    this.title.getSceneObject().enabled = speaking
    this.body.getSceneObject().enabled = speaking
    if (speaking) {
      const w = coachWords(a)
      if (this.title.text !== w.title) this.title.text = w.title
      if (this.body.text !== w.body) this.body.text = w.body
    }
    this.pulse = a.warn ? this.pulse + dt : 0
    this.warnBacking.enabled = a.warn && Math.floor(this.pulse * WARN_HZ * 2) % 2 === 0

    const target = cameraWorld.add(cameraRotation.multiplyVec3(OFFSET))
    this.pos = this.pos ? vec3.lerp(this.pos, target, FOLLOW) : target
    const t = this.root.getTransform()
    t.setWorldPosition(this.pos)
    t.setWorldRotation(cameraRotation)
  }
}
