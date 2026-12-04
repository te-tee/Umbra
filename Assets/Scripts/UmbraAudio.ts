/**
 * UmbraAudio.ts — dosimeter ticks (4 loops crossfaded by dose level), C-arm
 * servo, ready chime, and the patient's voice lines (optional clips Phyo records).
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

export class UmbraAudio {
  private ticks: (AudioComponent | null)[] = []
  private ticking: boolean = false
  private servo: AudioComponent | null
  private chime: AudioComponent | null
  private voiceStay: AudioComponent | null
  private voiceThanks: AudioComponent | null

  constructor(parent: SceneObject, cArm: SceneObject, voiceStay: AudioTrackAsset | null, voiceThanks: AudioTrackAsset | null) {
    const root = global.scene.createSceneObject("Audio")
    root.setParent(parent)
    for (let i = 1; i <= 4; i++) this.ticks.push(makeSource(root, "Tick" + i, track("tick" + i), false))
    this.servo = makeSource(cArm, "Servo", track("servo"), false) // parented to the C-arm
    this.chime = makeSource(root, "Chime", track("chime"), true)
    this.voiceStay = makeSource(root, "VoiceStay", voiceStay, false)
    this.voiceThanks = makeSource(root, "VoiceThanks", voiceThanks, false)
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
  playStay(): void { if (this.voiceStay) this.voiceStay.play(1) }
  playThanks(): void { if (this.voiceThanks) this.voiceThanks.play(1) }
}
