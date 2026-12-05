/**
 * RigPose.ts — small helpers to pose imported skinned models at runtime (R1).
 * The Sketchfab humans ship in a T-pose / standing clip, so we stop their
 * AnimationPlayer and turn a few bones by world-space deltas (independent of
 * each rig's local bone axes). Bones are matched by name substring.
 * Must not: know about the case or dose.
 */

/** Depth-first search for the first descendant whose name contains `part`. */
export function findDescendant(root: SceneObject, part: string): SceneObject | null {
  for (let i = 0; i < root.getChildrenCount(); i++) {
    const c = root.getChild(i)
    if (c.name.indexOf(part) >= 0) return c
    const deeper = findDescendant(c, part)
    if (deeper) return deeper
  }
  return null
}

/** Disable every AnimationPlayer under `root` so manual bone poses stick. */
export function stopAnimations(root: SceneObject): void {
  const ap = root.getComponent("Component.AnimationPlayer")
  if (ap) ap.enabled = false
  for (let i = 0; i < root.getChildrenCount(); i++) stopAnimations(root.getChild(i))
}

/** Turn a bone by `deg` about a world axis (applied on top of its current pose). */
export function turnBone(root: SceneObject, part: string, worldAxis: vec3, deg: number): boolean {
  const bone = findDescendant(root, part)
  if (!bone) return false
  const t = bone.getTransform()
  t.setWorldRotation(quat.angleAxis((deg * Math.PI) / 180, worldAxis).multiply(t.getWorldRotation()))
  return true
}

/** Collapse a bone (and everything skinned to its children) to nothing. */
export function hideBone(root: SceneObject, part: string): boolean {
  const bone = findDescendant(root, part)
  if (!bone) return false
  bone.getTransform().setLocalScale(new vec3(0.001, 0.001, 0.001))
  return true
}

/**
 * Cardiologist at the table: arms down from the T-pose, forearms forward over
 * the patient. Assumes the model faces +z with +x on its left (glTF default).
 */
export function poseDoctor(root: SceneObject): void {
  stopAnimations(root)
  const fwd = new vec3(0, 0, 1)
  const right = new vec3(1, 0, 0)
  turnBone(root, "LeftArm_", fwd, -72)
  turnBone(root, "RightArm_", fwd, 72)
  turnBone(root, "LeftForeArm", right, -75)
  turnBone(root, "RightForeArm", right, -75)
}

/**
 * Patient lying under the drape: no clip; arms hidden (the code-built arm + hand
 * stay interactive) and legs hidden (the bind pose bends them below the table;
 * the drape shows the legs).
 */
export function posePatient(root: SceneObject): void {
  stopAnimations(root)
  for (const bone of ["LeftArm_", "RightArm_", "LeftUpLeg", "RightUpLeg"]) hideBone(root, bone)
}

/** Move `holder` so the named bone lands on `targetWorld` (imported rigs carry internal offsets). */
export function alignBone(holder: SceneObject, part: string, targetWorld: vec3): boolean {
  const bone = findDescendant(holder, part)
  if (!bone) return false
  const t = holder.getTransform()
  t.setWorldPosition(t.getWorldPosition().add(targetWorld.sub(bone.getTransform().getWorldPosition())))
  return true
}
