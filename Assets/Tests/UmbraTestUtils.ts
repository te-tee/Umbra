/**
 * Shared helpers for Umbra LEAF scenarios. Never moves the camera: the user's
 * position in the world-root frame is changed by moving UmbraMain.worldRoot.
 */
import { expect } from "Leaf.lspkg/Utils/common/Expect"
import { findSceneObjectByName, nextFrame, sleep } from "Leaf.lspkg/Utils/common/Utils"
import { UmbraMain } from "../Scripts/UmbraMain"

export function getMain(): UmbraMain {
  const rootObj = findSceneObjectByName("UmbraRoot")
  expect(rootObj, "UmbraRoot scene object").toBeTruthy()
  const main = rootObj.getComponent(UmbraMain.getTypeName()) as UmbraMain
  expect(main, "UmbraMain component on UmbraRoot").toBeTruthy()
  return main
}

/** Move worldRoot so userLocalPosition() lands at floor point (x, z). */
export async function placeUserAt(main: UmbraMain, x: number, z: number): Promise<vec3> {
  const t = main.worldRoot.getTransform()
  for (let i = 0; i < 3; i++) {
    const u = main.userLocalPosition()
    const d = new vec3(x - u.x, 0, z - u.z)
    if (d.length < 0.05) break
    const worldDelta = t.getWorldTransform().multiplyDirection(d)
    t.setWorldPosition(t.getWorldPosition().sub(worldDelta))
  }
  await nextFrame()
  await nextFrame()
  return main.userLocalPosition()
}

/** Wait (polling each frame) until cond() is true or timeout. Returns whether it became true. */
export async function waitFor(cond: () => boolean, timeoutMs: number): Promise<boolean> {
  const t0 = getTime()
  while (!cond()) {
    if ((getTime() - t0) * 1000 > timeoutMs) return false
    await sleep(50)
  }
  return true
}

export function fmt(n: number, d: number = 3): string {
  return n.toFixed(d)
}
