/**
 * LEAF: shield_drag_casts_shadow — preview interaction + logic.
 * a) Pinch-drag "Shield" toward a floor point: it moves >= 30 cm, y stays at handle height.
 * b) At the ACTUAL landing: a point 40 cm behind it (away from ISO) is shadowed with
 *    RAO cine dose <= 0.2x; a point 60 cm sideways is not shadowed, dose unchanged.
 * c) Logic placement: shield root at (-40, y, -98) shadows the hand spot; at (95, y, -60) it does not.
 */
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario"
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { sleep } from "Leaf.lspkg/Utils/common/Utils"
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils"
import { dose, DoseState, inShadow, ISO_X, ISO_Z } from "../Scripts/Dose"
import { AimDragInteractor } from "./AimDragInteractor"
import { fmt, getMain } from "./UmbraTestUtils"

@component
export class ShieldDragCastsShadowScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.startCase()
    const hand = main.hand
    const si = findInteractableByName("Shield", undefined, true)
    expect(si, "Shield interactable").toBeTruthy()
    const rao: DoseState = { beamOn: true, mode: "cine", tubeAngleDeg: -30 }

    // a) Drag toward (-40, -98) (world-root frame).
    const p0 = main.shield.position
    const rootT = main.worldRoot.getTransform()
    const goalWorld = rootT.getWorldTransform().multiplyPoint(new vec3(-40, p0.y, -98))
    await new AimDragInteractor().aimDrag(si, goalWorld, 2500, 0.03)
    await sleep(300)
    const p1 = main.shield.position
    const moved = Math.sqrt((p1.x - p0.x) ** 2 + (p1.z - p0.z) ** 2)
    print(`[shield] drag: (${fmt(p0.x, 1)},${fmt(p0.y, 2)},${fmt(p0.z, 1)}) -> (${fmt(p1.x, 1)},${fmt(p1.y, 2)},${fmt(p1.z, 1)}) moved=${fmt(moved, 1)} cm dy=${fmt(p1.y - p0.y, 3)}`)
    expect(moved >= 30, `shield moved ${moved} >= 30 cm`).toBe(true)
    expect(Math.abs(p1.y - p0.y) < 1, `y stayed at handle height (dy=${p1.y - p0.y})`).toBe(true)

    // b) Shadow at the actual landing.
    const vx = p1.x - ISO_X, vz = p1.z - ISO_Z
    const vl = Math.sqrt(vx * vx + vz * vz)
    const ux = vx / vl, uz = vz / vl
    const P = [p1.x + 40 * ux, p1.z + 40 * uz]
    const Q = [p1.x - 60 * uz, p1.z + 60 * ux]
    const sh = main.state.shields
    const pIn = inShadow(P[0], P[1], sh)
    const pBare = dose(P[0], P[1], rao)
    const pSh = dose(P[0], P[1], { ...rao, shields: sh })
    const qIn = inShadow(Q[0], Q[1], sh)
    const qBare = dose(Q[0], Q[1], rao)
    const qSh = dose(Q[0], Q[1], { ...rao, shields: sh })
    print(`[shield] behind P=(${fmt(P[0], 1)},${fmt(P[1], 1)}) inShadow=${pIn} RAO cine ratio=${fmt(pSh / pBare, 3)}; side Q=(${fmt(Q[0], 1)},${fmt(Q[1], 1)}) inShadow=${qIn} diff=${Math.abs(qSh - qBare)}`)
    expect(pIn, "point behind landed shield is shadowed").toBe(true)
    expect(pSh / pBare <= 0.2, `behind ratio ${pSh / pBare} <= 0.2`).toBe(true)
    expect(qIn, "point beside landed shield not shadowed").toBe(false)
    expect(Math.abs(qSh - qBare) <= 1e-9, "dose beside unchanged").toBe(true)

    // c) Logic placement (no interaction).
    const st = main.shield.sceneObject.getTransform()
    const y = st.getLocalPosition().y
    st.setLocalPosition(new vec3(-40, y, -98))
    main.shield.update()
    const spotIn = inShadow(hand.spotX, hand.spotZ, main.state.shields)
    const spotRatio = dose(hand.spotX, hand.spotZ, { ...rao, shields: main.state.shields }) / dose(hand.spotX, hand.spotZ, rao)
    st.setLocalPosition(new vec3(95, y, -60))
    main.shield.update()
    const spotOut = inShadow(hand.spotX, hand.spotZ, main.state.shields)
    print(`[shield] placed (-40,-98): spot inShadow=${spotIn} ratio=${fmt(spotRatio, 3)}; placed (95,-60): spot inShadow=${spotOut}`)
    expect(spotIn, "shield at (-40,-98) shadows hand spot").toBe(true)
    expect(spotOut, "shield at (95,-60) does not shadow hand spot").toBe(false)
  }
}
