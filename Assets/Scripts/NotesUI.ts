/**
 * NotesUI.ts — N1 note strip on top of the debrief card (end of a round only;
 * the debrief exists only while the beam is off, so the strip never adds a panel
 * during the beam). Wording lives here.
 *   strip (always, collapsed)   [v Notes]   Add a note? (optional)   [Speak a note]
 *   panel (pinch the arrow)     drops down over the card's top: status line,
 *                               latest 3 notes (newest first, each with Delete), 3 quick-note chips
 * Taking a note is optional. The panel opens only on the arrow, or by itself
 * when voice is unavailable (the quick notes are the fallback).
 * Must not: compute anything about the run (notes are the nurse's own words).
 */
import { AMBER_TEXT, CardButton, TEXT, TEXT_DIM, TYPE, capsuleButton, glassSlab, makeText, setOrder } from "./CardUI"
import { CYAN, ColorMesh } from "./MeshKit"
import { Note, NoteSource, Notes, QUICK_NOTES, clip, noteRow, wrapText } from "./Notes"
import { VoiceNote, VoiceState } from "./VoiceNote"

/** Debrief card half-height (DebriefUI: Card 34 × 30). */
const CARD_HH = 30
const STRIP_HH = 4.5
const STRIP_HW = 34
/** Strip buttons (Notes toggle, Speak a note): one size for both. */
const STRIP_BTN_HW = 9
const STRIP_BTN_HH = 3.2
const STRIP_Y = CARD_HH + 2 + STRIP_HH
const PANEL_HW = 32
const PANEL_HH = 15
const PANEL_Y = STRIP_Y - STRIP_HH - 1 - PANEL_HH
/** The panel draws over the debrief card (orders 100..120). */
const PANEL_ORDER_BUMP = 30
/** How long "Saved" / "Didn't catch that" stays in the strip. */
const FLASH_S = 3
const ROWS = 3

export const STRIP_HINT = "Add a note? (optional)"
export const VOICE_OFF_TEXT = "Voice unavailable: tap a quick note."

export class NotesUI {
  readonly root: SceneObject
  readonly panel: SceneObject
  readonly voice: VoiceNote
  private notes: Notes
  private runIndex: () => number
  private chevron: SceneObject
  private toggleLabel: Text
  private middle: Text
  private micLabel: Text
  private status: Text
  private rows: Text[] = []
  private deleteHolders: SceneObject[] = []
  private deleteButtons: CardButton[] = []
  /** Notes behind each row this frame (newest first). */
  private rowNotes: Note[] = []
  private toggleButton: CardButton
  private micButton: CardButton
  private chipButtons: CardButton[] = []
  private flashT: number = 0
  /** Panel open (for tests). */
  expanded: boolean = false
  /** Last strip middle text (for tests). */
  middleText: string = ""

  constructor(card: SceneObject, base: Material, notes: Notes, runIndex: () => number) {
    this.notes = notes
    this.runIndex = runIndex
    const mat = base // card material: alpha-blended, drawn on top
    this.root = global.scene.createSceneObject("NotesStrip")
    this.root.setParent(card)

    // ---- strip ----
    glassSlab(this.root, "NotesStripPanel", mat, 0, STRIP_Y, STRIP_HW, STRIP_HH)
    // Polish 1: both buttons the same size, inset from the strip's rounded ends by the same gap as top/bottom
    // (concentric with the strip's end caps: inset = strip half-height - button half-height).
    const bx = STRIP_HW - (STRIP_HH - STRIP_BTN_HH) - STRIP_BTN_HW
    this.toggleButton = capsuleButton(this.root, mat, "NotesToggle", "", new vec3(-bx, STRIP_Y, 1), STRIP_BTN_HW, STRIP_BTN_HH, false)
    this.chevron = this.buildChevron(this.root, mat, new vec3(-bx - 5.5, STRIP_Y, 3.5))
    this.toggleLabel = makeText(this.root, "NotesToggleText", TYPE.chip, new vec3(-bx + 1.5, STRIP_Y, 3.5), "Notes")
    this.middle = makeText(this.root, "NotesHint", TYPE.label, new vec3(0, STRIP_Y, 1), STRIP_HINT, TEXT_DIM)
    this.micButton = capsuleButton(this.root, mat, "NotesMic", "", new vec3(bx, STRIP_Y, 1), STRIP_BTN_HW, STRIP_BTN_HH)
    this.micLabel = makeText(this.root, "NotesMicText", TYPE.label + 2, new vec3(bx, STRIP_Y, 3.5), "Speak a note")

    // ---- drop-down panel ----
    this.panel = global.scene.createSceneObject("NotesPanel")
    this.panel.setParent(this.root)
    glassSlab(this.panel, "NotesPanelBacking", mat, 0, PANEL_Y, PANEL_HW, PANEL_HH)
    const top = PANEL_Y + PANEL_HH
    this.status = makeText(this.panel, "NotesStatus", TYPE.label + 2, new vec3(0, top - 3.5, 1), "Your notes", TEXT_DIM)
    for (let i = 0; i < ROWS; i++) {
      const y = top - 8.5 - i * 4.2
      this.rows.push(makeText(this.panel, "NotesRow" + i, TYPE.label + 4, new vec3(-5, y, 1), ""))
      const holder = global.scene.createSceneObject("NotesDeleteRow" + i)
      holder.setParent(this.panel)
      this.deleteButtons.push(capsuleButton(holder, mat, "NotesDelete" + i, "", new vec3(PANEL_HW - 6, y, 1), 4.6, 1.8, false))
      makeText(holder, "NotesDeleteText" + i, TYPE.label - 2, new vec3(PANEL_HW - 6, y, 3.5), "Delete")
      this.deleteHolders.push(holder)
    }
    makeText(this.panel, "NotesQuickLabel", TYPE.label, new vec3(0, PANEL_Y - PANEL_HH + 10, 1), "Quick notes", TEXT_DIM)
    QUICK_NOTES.forEach((q, i) => {
      const pos = new vec3((i - 1) * 21, PANEL_Y - PANEL_HH + 4.5, 1)
      this.chipButtons.push(capsuleButton(this.panel, mat, "NotesQuick" + i, "", pos, 10, 3, false))
      makeText(this.panel, "NotesQuickText" + i, TYPE.label, pos.add(new vec3(0, 0, 2.5)), q)
    })
    bumpOrders(this.panel, PANEL_ORDER_BUMP)

    this.voice = new VoiceNote({
      onPartial: (t) => this.setMiddle("Listening… " + tail(t, 30), TEXT),
      onFinal: (t) => this.submit(t, "voice"),
      onNoSpeech: () => this.flash("Didn't catch that. Try again.", TEXT_DIM),
      onState: (s) => this.onVoiceState(s),
    })
    this.refresh()
  }

  /** Subscribe from OnStartEvent while the debrief card is still enabled (before DebriefUI.bind hides it). */
  bind(): void {
    this.toggleButton.bind(() => {
      if (this.visible) this.setExpanded(!this.expanded)
    })
    this.micButton.bind(() => {
      if (!this.visible) return
      if (this.voice.listening) this.voice.stop()
      else this.voice.start()
    })
    this.chipButtons.forEach((b, i) =>
      b.bind(() => {
        if (this.visible && this.expanded) this.submit(QUICK_NOTES[i], "chip")
      }),
    )
    for (const h of this.deleteHolders) h.enabled = true // UIKit buttons bind on enabled objects
    this.deleteButtons.forEach((b, i) =>
      b.bind(() => {
        if (this.visible && this.expanded) this.deleteRow(i)
      }),
    )
    this.setExpanded(false)
    this.refresh()
  }

  get visible(): boolean {
    return this.root.isEnabledInHierarchy
  }

  /** Every note goes through here (voice final, quick chip, tests). */
  submit(text: string, source: NoteSource): Note | null {
    const n = this.notes.add(text, source, this.runIndex())
    this.refresh()
    if (n) this.flash("Saved: " + clip(n.text, 26), TEXT)
    return n
  }

  /** Delete the note on row i (newest first). Tests call it too. */
  deleteRow(i: number): boolean {
    const n = this.rowNotes[i]
    if (!n || !this.notes.remove(n)) return false
    this.refresh()
    this.flash("Deleted.", TEXT_DIM)
    return true
  }

  /** Debrief opened: start collapsed with the hint. */
  onDebriefShown(): void {
    this.voice.cancel()
    this.setExpanded(false)
    this.flashT = 0
    this.setMiddle(STRIP_HINT, TEXT_DIM)
    this.refresh()
  }

  setExpanded(on: boolean): void {
    this.expanded = on
    this.panel.enabled = on
    this.chevron.getTransform().setLocalRotation(quat.angleAxis(on ? Math.PI : 0, vec3.forward()))
  }

  /** Redraw the toggle count and the note rows. */
  refresh(): void {
    this.toggleLabel.text = "Notes"
    const newest = this.notes.all().reverse().slice(0, ROWS)
    this.rowNotes = newest
    for (let i = 0; i < ROWS; i++) {
      this.rows[i].text = i < newest.length ? noteRow(newest[i]) : i === 0 ? "No notes yet." : ""
      this.deleteHolders[i].enabled = i < newest.length
    }
    this.rows[0].textFill.color = newest.length > 0 ? TEXT : TEXT_DIM
  }

  /** Rows shown in the panel (for tests). */
  get rowTexts(): string[] {
    return this.rows.map((r) => r.text).filter((s) => s.length > 0)
  }

  get statusText(): string {
    return this.status.text
  }

  tick(dt: number): void {
    if (!this.visible) {
      this.voice.cancel()
      return
    }
    this.voice.tick(dt)
    if (this.flashT > 0) {
      this.flashT -= dt
      if (this.flashT <= 0 && !this.voice.listening) this.setMiddle(this.voice.state === "unavailable" ? "Voice unavailable" : STRIP_HINT, this.voice.state === "unavailable" ? AMBER_TEXT : TEXT_DIM)
    }
  }

  private onVoiceState(s: VoiceState): void {
    this.micLabel.text = s === "listening" ? "Stop" : s === "unavailable" ? "Voice off" : "Speak a note"
    if (s === "listening") {
      this.flashT = 0
      this.setMiddle("Listening…", TEXT)
      this.status.text = "Listening… pinch Stop when done."
      this.status.textFill.color = TEXT
    } else if (s === "unavailable") {
      this.flashT = 0
      this.setMiddle("Voice unavailable", AMBER_TEXT)
      this.status.text = VOICE_OFF_TEXT
      this.status.textFill.color = AMBER_TEXT
      this.setExpanded(true) // fallback: show the quick notes
    } else {
      if (this.flashT <= 0) this.setMiddle(STRIP_HINT, TEXT_DIM)
      this.status.text = "Your notes"
      this.status.textFill.color = TEXT_DIM
    }
  }

  private flash(s: string, color: vec4): void {
    this.setMiddle(s, color)
    this.flashT = FLASH_S
  }

  private setMiddle(s: string, color: vec4): void {
    this.middleText = s
    this.middle.text = s
    this.middle.textFill.color = color
  }

  /** Small cyan triangle pointing down (rotates 180° when open). Double-sided. */
  private buildChevron(parent: SceneObject, mat: Material, pos: vec3): SceneObject {
    const m = new ColorMesh()
    const a = m.addVertex(-1.4, 0.7, 0, 0, 0, 1, CYAN)
    const b = m.addVertex(0, -0.9, 0, 0, 0, 1, CYAN)
    const c = m.addVertex(1.4, 0.7, 0, 0, 0, 1, CYAN)
    m.addTri(a, b, c)
    m.addTri(a, c, b)
    const holder = global.scene.createSceneObject("NotesChevron")
    holder.setParent(parent)
    holder.getTransform().setLocalPosition(pos)
    setOrder(m.build(holder, "NotesChevronMesh", mat), 121)
    return holder
  }
}

// ---- During the run: notes strip above the coach card (top-left corner) ----
/** Coach card half-width (CoachUI HALF_W); the card's top edge is y = 0 in its frame. */
const COACH_HW = 19
const RUN_STRIP_HH = 2.8
/** Gap between the coach card, the notes panel and the strip. */
const RUN_GAP = 1
/** Characters per line in the run panel (coach card width at size 20). */
const RUN_WRAP = 30
const RUN_LINE_H = 3.6
const RUN_PAD = 2.2
/** Newest notes shown during a run, and lines per note (a long note is clipped). */
export const RUN_ROWS = 2
export const RUN_NOTE_LINES = 3
const RUN_PANEL_ORDER = 92

/** Newest-first notes (at most `rows`), each wrapped to at most `maxLines` lines, a blank line between notes. */
export function runPanelLines(notes: Note[], width: number = RUN_WRAP, rows: number = RUN_ROWS, maxLines: number = RUN_NOTE_LINES): string[] {
  const out: string[] = []
  notes
    .slice()
    .reverse()
    .slice(0, rows)
    .forEach((n, i) => {
      if (i > 0) out.push("")
      let lines = wrapText(n.text, width)
      if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines)
        lines[maxLines - 1] = clip(lines[maxLines - 1] + " …", width)
      }
      for (const l of lines) out.push(l)
    })
  return out
}

/**
 * Collapsed "v Notes" capsule on top of the coach card, only when there are notes.
 * Pinch: the capsule moves up and the newest notes (wrapped) fill the space between
 * it and the coach card, so nothing covers the coach. A coach warning collapses it.
 */
export class RunNotesStrip {
  readonly root: SceneObject
  private mat: Material
  private label: Text
  private chevron: SceneObject
  private toggle: CardButton
  private stripNode: SceneObject
  private panel: SceneObject
  private panelHH: number = 0
  private panelSlab: SceneObject | null = null
  private body: Text
  private shownVersion: number = -1
  private hasNotes: boolean = false
  /** Panel open (for tests). */
  expanded: boolean = false
  /** Lines in the open panel (for tests). */
  lines: string[] = []

  constructor(coachRoot: SceneObject, base: Material) {
    this.mat = base
    this.root = global.scene.createSceneObject("RunNotesStrip")
    this.root.setParent(coachRoot)
    // The capsule alone is the strip (a glass slab behind it doubled the outline).
    this.stripNode = global.scene.createSceneObject("RunNotesStripNode")
    this.stripNode.setParent(this.root)
    this.toggle = capsuleButton(this.stripNode, base, "RunNotesToggle", "", new vec3(0, 0, 0.5), COACH_HW, RUN_STRIP_HH, false)
    this.chevron = buildChevronAt(this.stripNode, base, new vec3(-COACH_HW + 4, 0, 3))
    this.label = makeText(this.stripNode, "RunNotesLabel", TYPE.chip, new vec3(0, 0, 3), "Notes")
    this.panel = global.scene.createSceneObject("RunNotesPanel")
    this.panel.setParent(this.root)
    this.body = makeText(this.panel, "RunNotesBody", 20, new vec3(0, -10, 1), "", TEXT, RUN_PANEL_ORDER + 5)
    this.panel.enabled = false
  }

  /** From OnStartEvent. The coach card starts disabled, so it is enabled just for the bind. */
  bind(): void {
    const coach = this.root.getParent()
    const was = coach.enabled
    coach.enabled = true
    this.toggle.bind(() => {
      if (this.root.isEnabledInHierarchy && this.hasNotes) this.setExpanded(!this.expanded)
    })
    coach.enabled = was
  }

  get visible(): boolean {
    return this.root.isEnabledInHierarchy
  }

  setExpanded(on: boolean): void {
    this.expanded = on
    this.panel.enabled = on
    this.chevron.getTransform().setLocalRotation(quat.angleAxis(on ? Math.PI : 0, vec3.forward()))
    this.placeStrip()
  }

  /**
   * Room left under the open panel in the coach card's frame (card top = 0), read from the
   * live strip position: strip bottom − panel height. >= 0 means the notes don't cover the card (for tests).
   */
  get panelBottom(): number {
    const stripY = this.stripNode.getTransform().getLocalPosition().y
    return stripY - RUN_STRIP_HH - this.panelHH * 2 - RUN_GAP
  }

  /** Strip sits just above the card; when open it moves up by the panel's height. */
  private placeStrip(): void {
    const up = this.expanded ? this.panelHH * 2 + RUN_GAP : 0
    this.stripNode.getTransform().setLocalPosition(new vec3(0, RUN_GAP + RUN_STRIP_HH + up, 0))
  }

  /** Every frame while the coach card shows. warn = the coach is warning (collapse). */
  update(notes: Notes, warn: boolean): void {
    this.hasNotes = notes.count > 0
    this.root.enabled = this.hasNotes
    if (!this.hasNotes) {
      if (this.expanded) this.setExpanded(false)
      return
    }
    if (warn && this.expanded) this.setExpanded(false)
    if (notes.version === this.shownVersion) return
    this.shownVersion = notes.version
    this.label.text = "Notes"
    this.lines = runPanelLines(notes.all())
    this.rebuildPanel()
  }

  private rebuildPanel(): void {
    const hh = (this.lines.length * RUN_LINE_H) / 2 + RUN_PAD
    this.panelHH = hh
    const cy = RUN_GAP + hh // fills the space between the coach card and the raised strip
    if (this.panelSlab) this.panelSlab.destroy()
    this.panelSlab = glassSlab(this.panel, "RunNotesPanelBacking", this.mat, 0, cy, COACH_HW, hh, RUN_PANEL_ORDER)
    this.body.text = this.lines.join("\n")
    this.body.getSceneObject().getTransform().setLocalPosition(new vec3(0, cy, 1))
    this.placeStrip()
  }
}

/** Small cyan triangle pointing down, double-sided. */
function buildChevronAt(parent: SceneObject, mat: Material, pos: vec3): SceneObject {
  const m = new ColorMesh()
  const a = m.addVertex(-1.2, 0.6, 0, 0, 0, 1, CYAN)
  const b = m.addVertex(0, -0.8, 0, 0, 0, 1, CYAN)
  const c = m.addVertex(1.2, 0.6, 0, 0, 0, 1, CYAN)
  m.addTri(a, b, c)
  m.addTri(a, c, b)
  const holder = global.scene.createSceneObject("RunNotesChevron")
  holder.setParent(parent)
  holder.getTransform().setLocalPosition(pos)
  setOrder(m.build(holder, "RunNotesChevronMesh", mat), 121)
  return holder
}

/** The end of a live transcript (the newest words matter while speaking). */
function tail(s: string, n: number): string {
  return s.length <= n ? s : "…" + s.slice(s.length - n + 1)
}

/** Raise render order of every mesh and text under obj (the panel must draw over the card). */
function bumpOrders(obj: SceneObject, by: number): void {
  const v = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
  if (v) v.renderOrder += by
  const t = obj.getComponent("Component.Text") as Text
  if (t) t.renderOrder += by
  for (let i = 0; i < obj.getChildrenCount(); i++) bumpOrders(obj.getChild(i), by)
}
