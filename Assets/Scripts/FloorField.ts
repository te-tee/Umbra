/**
 * FloorField.ts — the signature surface: ONE floor mesh (49x49 vertex grid,
 * i.e. 48x48 cells, ~9 cm) coloured from dose(). Additive blend, so safe floor =
 * black = nothing drawn. Refreshes ~10x/s (30x/s while the ripple runs or fading).
 * Polish 2: the glow fades in from the threshold (no hard outline), and when the
 * beam fires a warm ripple runs out from the patient; it stays dark in the
 * shield's shadow, so the shadow shows as a gap in the ring.
 * Must not: own dose maths (calls Dose.ts) or case state.
 */
import { DoseState, ISO_X, ISO_Z, dose, doseLevel, inShadow } from "./Dose"
import { AMBER, ColorMesh, RGBA, lerpColor, MAGENTA } from "./MeshKit"

const CELLS = 48
const SIZE_CM = 440
const FADE_S = 0.4
const STEADY_INTERVAL_S = 0.1
const ANIM_INTERVAL_S = 1 / 30

/** Ripple: front speed, band half-width, life. Reaches the field corner (~3.1 m) in ~0.9 s. */
export const RIPPLE_SPEED_CM_S = 350
export const RIPPLE_WIDTH_CM = 28
export const RIPPLE_S = 0.95
const RIPPLE_GAIN = 0.85
const FILL_EDGE_CM = 50
/** Below this level the glow fades out smoothly instead of stepping to 25 %. */
const EDGE_KNEE = 0.15
const RIPPLE_TINT: RGBA = [1.0, 0.78, 0.5, 1]

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Field glow colour for a display level 0..1: continuous from black at 0 (no outline step). */
export function fieldColor(level: number): RGBA {
  if (level <= 0) return [0, 0, 0, 1]
  const c = lerpColor(AMBER, MAGENTA, level)
  const b = smoothstep(0, EDGE_KNEE, level) * (0.25 + 0.75 * level)
  return [c[0] * b, c[1] * b, c[2] * b, 1]
}

/** Ripple brightness 0..1 at distance r (cm) from the patient, t s after the beam fired. */
export function rippleAt(r: number, t: number): number {
  if (t < 0 || t > RIPPLE_S) return 0
  const d = (r - RIPPLE_SPEED_CM_S * t) / RIPPLE_WIDTH_CM
  const life = 1 - t / RIPPLE_S
  return Math.exp(-d * d) * life * life
}

/**
 * Colour of one floor point. `shown` = the beam state to draw (beam on), `fade` 0..1,
 * `sinceFire` = seconds since the beam fired (null = no ripple / fill, e.g. fading out).
 */
export function fieldPointColor(x: number, z: number, shown: DoseState, fade: number, sinceFire: number | null): RGBA {
  let level = doseLevel(dose(x, z, shown)) * fade
  let ripple = 0
  if (sinceFire !== null) {
    const r = Math.sqrt((x - ISO_X) * (x - ISO_X) + (z - ISO_Z) * (z - ISO_Z))
    // The field fills in just behind the ripple front.
    level *= smoothstep(0, FILL_EDGE_CM, RIPPLE_SPEED_CM_S * sinceFire - r)
    if (!inShadow(x, z, shown.shields)) ripple = rippleAt(r, sinceFire) * RIPPLE_GAIN
  }
  const c = fieldColor(level)
  return [
    Math.min(1, c[0] + RIPPLE_TINT[0] * ripple),
    Math.min(1, c[1] + RIPPLE_TINT[1] * ripple),
    Math.min(1, c[2] + RIPPLE_TINT[2] * ripple),
    1,
  ]
}

export class FloorField {
  readonly sceneObject: SceneObject
  private mesh: ColorMesh
  private xs: number[] = []
  private zs: number[] = []
  private sinceRefresh: number = 0
  private fade: number = 0 // 1 = fully shown, fades to 0 after beam stops
  private lastAngle: number = 0
  private lastMode: DoseState["mode"] = "fluoro"

  constructor(parent: SceneObject, additiveMaterial: Material, floorY: number) {
    this.mesh = new ColorMesh()
    const n = CELLS + 1
    const step = SIZE_CM / CELLS
    const black: RGBA = [0, 0, 0, 1]
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = ISO_X - SIZE_CM / 2 + i * step
        const z = ISO_Z - SIZE_CM / 2 + j * step
        this.xs.push(x)
        this.zs.push(z)
        this.mesh.addVertex(x, floorY + 0.5, z, 0, 1, 0, black)
      }
    }
    // CCW seen from above (+Y): (v00, v01, v10), (v10, v01, v11) — verified by cross product.
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const v00 = j * n + i
        const v10 = v00 + 1
        const v01 = v00 + n
        const v11 = v01 + 1
        this.mesh.addTri(v00, v01, v10)
        this.mesh.addTri(v10, v01, v11)
      }
    }
    this.sceneObject = this.mesh.build(parent, "FloorField", additiveMaterial)
  }

  update(dt: number, state: DoseState, beamElapsed: number): void {
    if (state.beamOn) {
      this.fade = 1
      this.lastAngle = state.tubeAngleDeg
      this.lastMode = state.mode
    } else if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - dt / FADE_S)
    } else {
      return // nothing to draw, already cleared
    }
    const fresh = state.beamOn && beamElapsed < Math.max(RIPPLE_S, SIZE_CM / RIPPLE_SPEED_CM_S)
    const animating = fresh || !state.beamOn
    this.sinceRefresh += dt
    if (this.sinceRefresh < (animating ? ANIM_INTERVAL_S : STEADY_INTERVAL_S) && this.fade > 0) return
    this.sinceRefresh = 0

    // While fading, keep showing the last beam's field, dimmed.
    const shown: DoseState = { beamOn: true, mode: this.lastMode, tubeAngleDeg: this.lastAngle, shields: state.shields }
    const sinceFire = fresh ? beamElapsed : null
    for (let k = 0; k < this.xs.length; k++) {
      this.mesh.setColor(k, fieldPointColor(this.xs[k], this.zs[k], shown, this.fade, sinceFire))
    }
    this.mesh.commit()
  }
}
