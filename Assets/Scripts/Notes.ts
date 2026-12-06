/**
 * Notes.ts — N1 reflection notes: the one store every note goes through
 * (voice, quick-note chips, LEAF tests). Session only: nothing is persisted.
 * Pure: no scene objects, no UI.
 */
export type NoteSource = "voice" | "chip"

export interface Note {
  text: string
  source: NoteSource
  /** Run the note was taken after (0 = first try). */
  run: number
}

/** Oldest notes drop off past this. */
export const MAX_NOTES = 20
/** Longest note kept (a long ramble is clipped). */
export const MAX_NOTE_CHARS = 120

/** One-tap notes: the three lessons a nurse most often names (fallback when voice is off). */
export const QUICK_NOTES = ["Shield up first", "Step back on cine", "Hand from the shadow"]

/** Trim, collapse whitespace, capitalise the first letter, clip. "" when nothing is left. */
export function cleanNote(s: string): string {
  const t = (s || "").replace(/\s+/g, " ").trim()
  if (t.length === 0) return ""
  const c = t.charAt(0).toUpperCase() + t.slice(1)
  return c.length > MAX_NOTE_CHARS ? c.slice(0, MAX_NOTE_CHARS) : c
}

/** "Step back on cine and…" — clip to n characters with an ellipsis. */
export function clip(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…"
}

/** Word-wrap to lines of at most `width` characters (a longer single word is cut). */
export function wrapText(s: string, width: number): string[] {
  const lines: string[] = []
  let line = ""
  for (const w0 of s.split(" ")) {
    let w = w0
    while (w.length > width) {
      if (line) lines.push(line)
      lines.push(w.slice(0, width))
      w = w.slice(width)
      line = ""
    }
    if (!line) line = w
    else if (line.length + 1 + w.length <= width) line += " " + w
    else {
      lines.push(line)
      line = w
    }
  }
  if (line) lines.push(line)
  return lines
}

/** One row in the note panel. */
export function noteRow(n: Note): string {
  return "- " + clip(n.text, 38)
}

export class Notes {
  private list: Note[] = []
  /** Bumps on every change (UIs redraw when it moves). */
  version: number = 0

  /** Add a note; returns it, or null when the text is empty. */
  add(text: string, source: NoteSource, run: number): Note | null {
    const t = cleanNote(text)
    if (t.length === 0) return null
    const n: Note = { text: t, source, run }
    this.list.push(n)
    if (this.list.length > MAX_NOTES) this.list.shift()
    this.version++
    return n
  }

  /** Delete one note; false if it was not found. */
  remove(n: Note): boolean {
    const i = this.list.indexOf(n)
    if (i < 0) return false
    this.list.splice(i, 1)
    this.version++
    return true
  }

  /** Oldest first (a copy). */
  all(): Note[] {
    return this.list.slice()
  }

  latest(): Note | null {
    return this.list.length > 0 ? this.list[this.list.length - 1] : null
  }

  get count(): number {
    return this.list.length
  }

  clear(): void {
    this.list = []
    this.version++
  }
}
