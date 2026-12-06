/**
 * VoiceNote.ts — N1: one spoken note via the Specs ASR module (speech-to-text).
 * start() listens; the first final transcript ends the note. stop() while
 * listening keeps what was heard so far. Any ASR error (not logged in, no
 * internet, no mic) switches to "unavailable" so the UI can offer the quick notes.
 * Only the text leaves this class; audio goes to Snap's ASR service and is not kept.
 * In Lens Studio the ASR only hears the mic in a visible Preview panel, with
 * My Lenses login and the macOS mic permission (spike 2026-12-06).
 * Tests call handleTranscript()/handleError() directly (headless previews get no audio).
 */
export type VoiceState = "idle" | "listening" | "unavailable"

/** Give up after this long with nothing heard. */
export const LISTEN_MAX_S = 12
/** Silence that ends a phrase. */
const SILENCE_MS = 1200

export interface VoiceHandlers {
  onPartial: (text: string) => void
  onFinal: (text: string) => void
  /** Nothing heard before the time limit. */
  onNoSpeech: () => void
  onState: (s: VoiceState) => void
}

export class VoiceNote {
  state: VoiceState = "idle"
  partial: string = ""
  /** Last ASR error code (for tests/logs); -1 = none. */
  lastError: number = -1
  private asr: any = null
  private listenT: number = 0
  private h: VoiceHandlers

  constructor(h: VoiceHandlers) {
    this.h = h
  }

  get listening(): boolean {
    return this.state === "listening"
  }

  /** Start listening (also retries after "unavailable"). */
  start(): void {
    if (this.listening) return
    this.partial = ""
    this.listenT = 0
    this.setState("listening")
    try {
      if (!this.asr) this.asr = require("LensStudio:AsrModule")
      const options = AsrModule.AsrTranscriptionOptions.create()
      options.silenceUntilTerminationMs = SILENCE_MS
      options.mode = AsrModule.AsrMode.HighAccuracy
      options.onTranscriptionUpdateEvent.add((e: AsrModule.TranscriptionUpdateEvent) => this.handleTranscript(e.text, e.isFinal))
      options.onTranscriptionErrorEvent.add((code: AsrModule.AsrStatusCode) => this.handleError(code as unknown as number))
      this.asr.startTranscribing(options)
    } catch (e) {
      print("VoiceNote: ASR failed to start: " + e)
      this.handleError(0)
    }
  }

  /** Stop; if something was heard, it becomes the note. */
  stop(): void {
    if (!this.listening) return
    const heard = this.partial
    this.end("idle")
    if (heard.trim().length > 0) this.h.onFinal(heard)
  }

  /** Stop and drop anything heard (the card closed). */
  cancel(): void {
    if (this.listening) this.end("idle")
  }

  tick(dt: number): void {
    if (!this.listening) return
    this.listenT += dt
    if (this.listenT < LISTEN_MAX_S) return
    if (this.partial.trim().length > 0) this.stop()
    else {
      this.end("idle")
      this.h.onNoSpeech()
    }
  }

  /** ASR update (public for tests). */
  handleTranscript(text: string, isFinal: boolean): void {
    if (!this.listening) return
    if (isFinal && text.trim().length > 0) {
      this.end("idle")
      this.h.onFinal(text)
      return
    }
    this.partial = text
    this.h.onPartial(text)
  }

  /** ASR error (public for tests): voice is off until the next start(). */
  handleError(code: number): void {
    this.lastError = code
    print("VoiceNote: ASR error " + code)
    this.end("unavailable")
  }

  private end(s: VoiceState): void {
    if (this.asr && this.listening) {
      try {
        const p = this.asr.stopTranscribing()
        if (p && p.catch) p.catch(() => {})
      } catch (e) {
        // already stopped
      }
    }
    this.partial = ""
    this.setState(s)
  }

  private setState(s: VoiceState): void {
    this.state = s
    this.h.onState(s)
  }
}
