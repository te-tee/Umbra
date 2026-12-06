/**
 * UmbraAudio.ts — dosimeter ticks (4 loops crossfaded by dose level), C-arm
 * servo, ready chime, the patient's voice lines (ElevenLabs v3 "George", in pain) and
 * the doctor's cues (R1: Kokoro TTS clips, spatial from the doctor's head).
 * Must not: decide WHEN things happen (main calls these).
 */

function track(path: string): AudioTrackAsset | null {
  // requireAsset needs string literals; the switch keeps each one literal.
  try {
    switch (path) {
      case "tick1": return requireAsset("../GeneratedSFX/UmbraTick1.wav") as AudioTrackAsset
      case "tick2": return requireAsset("../GeneratedSFX/UmbraTick2.wav") as AudioTrackAsset
      case "tick3": return requireAsset("../GeneratedSFX/UmbraTick3.wav") as AudioTrackAsset
      case "tick4": return requireAsset("../GeneratedSFX/UmbraTick4.wav") as AudioTrackAsset
      case "servo": return requireAsset("../GeneratedSFX/UmbraServo.wav") as AudioTrackAsset
      case "chime": return requireAsset("../GeneratedSFX/UmbraChime.wav") as AudioTrackAsset
      case "warn": return requireAsset("../GeneratedSFX/UmbraWarn.wav") as AudioTrackAsset
      case "timeout": return requireAsset("../Audio/doctor_timeout.wav") as AudioTrackAsset
      case "fluoro": return requireAsset("../Audio/doctor_fluoro.wav") as AudioTrackAsset
      case "lao": return requireAsset("../Audio/doctor_lao.wav") as AudioTrackAsset
      case "rao": return requireAsset("../Audio/doctor_rao.wav") as AudioTrackAsset
      case "cineCountdown": return requireAsset("../Audio/doctor_cine_countdown.wav") as AudioTrackAsset
      case "cine": return requireAsset("../Audio/doctor_cine.wav") as AudioTrackAsset
      case "done": return requireAsset("../Audio/doctor_done.wav") as AudioTrackAsset
    }
  } catch (e) {
    print("UmbraAudio: missing sound " + path)
  }
  return null
}

function makeSource(parent: SceneObject, name: string, asset: AudioTrackAsset | null, lowLatency: boolean): AudioComponent | null {
  if (!asset) return null
  const obj = global.scene.createSceneObject(name)
  obj.setParent(parent)
  const ac = obj.createComponent("Component.AudioComponent") as AudioComponent
  ac.audioTrack = asset
  ac.playbackMode = lowLatency ? Audio.PlaybackMode.LowLatency : Audio.PlaybackMode.LowPower
  return ac
}

/** The doctor's spoken cues, in case order. */
export type DoctorLine = "timeout" | "fluoro" | "lao" | "rao" | "cineCountdown" | "cine" | "done"
const DOCTOR_LINES: DoctorLine[] = ["timeout", "fluoro", "lao", "rao", "cineCountdown", "cine", "done"]

export class UmbraAudio {
  private doctor: Map<DoctorLine, AudioComponent | null> = new Map()
  /** Last doctor line played (for tests). */
  lastDoctorLine: DoctorLine | null = null
  private ticks: (AudioComponent | null)[] = []
  private ticking: boolean = false

  /** The dose tick is playing (for tests: silent in Assess). */
  get isTicking(): boolean {
    return this.ticking
  }
  private servo: AudioComponent | null
  private chime: AudioComponent | null
  private warn: AudioComponent | null
  private voiceStay: AudioComponent | null
  private voiceThanks: AudioComponent | null

  constructor(
    parent: SceneObject,
    cArm: SceneObject,
    doctorHead: SceneObject,
    voiceStay: AudioTrackAsset | null,
    voiceThanks: AudioTrackAsset | null,
  ) {
    const root = global.scene.createSceneObject("Audio")
    root.setParent(parent)
    for (let i = 1; i <= 4; i++) this.ticks.push(makeSource(root, "Tick" + i, track("tick" + i), false))
    this.servo = makeSource(cArm, "Servo", track("servo"), false) // parented to the C-arm
    this.chime = makeSource(root, "Chime", track("chime"), true)
    this.warn = makeSource(root, "Warn", track("warn"), true)
    this.voiceStay = makeSource(root, "VoiceStay", voiceStay, false)
    this.voiceThanks = makeSource(root, "VoiceThanks", voiceThanks, false)
    for (const line of DOCTOR_LINES) this.doctor.set(line, makeSource(doctorHead, "Doctor_" + line, track(line), false))
  }

  /** Doctor speaks a cue (stops any line still playing). */
  playDoctor(line: DoctorLine): void {
    this.doctor.forEach((ac) => { if (ac && ac.isPlaying()) ac.stop(false) })
    const ac = this.doctor.get(line)
    if (ac) ac.play(1)
    this.lastDoctorLine = line
  }

  /** level 0..1 from doseLevel(); beamOn=false silences the ticks. */
  setDoseLevel(level: number, beamOn: boolean): void {
    if (beamOn && !this.ticking) {
      for (const t of this.ticks) if (t) { t.volume = 0; t.play(-1) }
      this.ticking = true
    } else if (!beamOn && this.ticking) {
      for (const t of this.ticks) if (t) t.stop(true)
      this.ticking = false
    }
    if (!this.ticking) return
    const p = level * 3 // 0..3 across the four loops
    for (let i = 0; i < 4; i++) {
      const t = this.ticks[i]
      if (t) t.volume = level <= 0 ? 0 : Math.max(0, 1 - Math.abs(p - i))
    }
  }

  playServo(): void { if (this.servo) this.servo.play(1) }
  playChime(): void { if (this.chime) this.chime.play(1) }
  /** Coach exposure warning (two short beeps). */
  playWarn(): void { if (this.warn) this.warn.play(1) }
  playStay(): void { if (this.voiceStay) this.voiceStay.play(1) }
  playThanks(): void { if (this.voiceThanks) this.voiceThanks.play(1) }
}
