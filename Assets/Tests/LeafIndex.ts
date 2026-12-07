import { scenariosIndex } from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import { ScenarioMetadata } from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import { Rule1TubeSideHotterScenario } from "./Rule1TubeSideHotterScenario"
import { Rule2InverseSquareScenario } from "./Rule2InverseSquareScenario"
import { M2PedalBloomsFieldScenario } from "./M2PedalBloomsFieldScenario"
import { Rule3ShieldShadowScenario } from "./Rule3ShieldShadowScenario"
import { LobeFollowsTubeScenario } from "./LobeFollowsTubeScenario"
import { HandTakeReleaseScenario } from "./HandTakeReleaseScenario"
import { ShieldDragCastsShadowScenario } from "./ShieldDragCastsShadowScenario"
import { ToastOnceScenario } from "./ToastOnceScenario"
import { M4DebriefMathsScenario } from "./M4DebriefMathsScenario"
import { M4TwoRunsTwoTrailsScenario } from "./M4TwoRunsTwoTrailsScenario"
import { M5IntroSourcesScenario } from "./M5IntroSourcesScenario"
import { M5IsodoseScenario } from "./M5IsodoseScenario"
import { M5HandBehindShieldScenario } from "./M5HandBehindShieldScenario"
import { M6HandDebriefScenario } from "./M6HandDebriefScenario"
import { M6ShadowEdgeScenario } from "./M6ShadowEdgeScenario"
import { R1DoctorRunsCaseScenario } from "./R1DoctorRunsCaseScenario"
import { R1CoachWarnsScenario } from "./R1CoachWarnsScenario"
import { R2YouChipScenario } from "./R2YouChipScenario"
import { R2DebriefVerdictScenario } from "./R2DebriefVerdictScenario"
import { R2OnePanelScenario } from "./R2OnePanelScenario"
import { R3aGownUpScenario } from "./R3aGownUpScenario"
import { R3bAssessScenario } from "./R3bAssessScenario"
import { N1NotesScenario } from "./N1NotesScenario"
import { N2FinishScenario } from "./N2FinishScenario"
import { N3ComfortScenario } from "./N3ComfortScenario"
import { P1DebriefLayoutScenario } from "./P1DebriefLayoutScenario"
import { P2FieldSignatureScenario } from "./P2FieldSignatureScenario"
import { P3DesignSystemScenario } from "./P3DesignSystemScenario"
import { R4ReplayScenario } from "./R4ReplayScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    { id: "rule1_tube_side_hotter", typename: Rule1TubeSideHotterScenario.getTypeName() },
    { id: "rule2_inverse_square", typename: Rule2InverseSquareScenario.getTypeName() },
    { id: "m2_pedal_blooms_field", typename: M2PedalBloomsFieldScenario.getTypeName() },
    { id: "rule3_shield_shadow", typename: Rule3ShieldShadowScenario.getTypeName() },
    { id: "lobe_follows_tube", typename: LobeFollowsTubeScenario.getTypeName() },
    { id: "hand_take_release", typename: HandTakeReleaseScenario.getTypeName() },
    { id: "shield_drag_casts_shadow", typename: ShieldDragCastsShadowScenario.getTypeName() },
    { id: "toast_once", typename: ToastOnceScenario.getTypeName() },
    { id: "m4_debrief_maths", typename: M4DebriefMathsScenario.getTypeName() },
    { id: "m4_two_runs_two_trails", typename: M4TwoRunsTwoTrailsScenario.getTypeName() },
    { id: "m5_intro_start_sources", typename: M5IntroSourcesScenario.getTypeName() },
    { id: "m5_isodose_lines", typename: M5IsodoseScenario.getTypeName() },
    { id: "m5_hand_behind_shield", typename: M5HandBehindShieldScenario.getTypeName() },
    { id: "m6_hand_debrief", typename: M6HandDebriefScenario.getTypeName() },
    { id: "m6_shadow_edge", typename: M6ShadowEdgeScenario.getTypeName() },
    { id: "r1_doctor_runs_case", typename: R1DoctorRunsCaseScenario.getTypeName() },
    { id: "r1_coach_warns", typename: R1CoachWarnsScenario.getTypeName() },
    { id: "r2_you_chip", typename: R2YouChipScenario.getTypeName() },
    { id: "r2_debrief_verdict", typename: R2DebriefVerdictScenario.getTypeName() },
    { id: "r2_one_panel_in_beam", typename: R2OnePanelScenario.getTypeName() },
    { id: "r3a_gown_up_tips", typename: R3aGownUpScenario.getTypeName() },
    { id: "r3b_assess", typename: R3bAssessScenario.getTypeName() },
    { id: "n1_reflection_notes", typename: N1NotesScenario.getTypeName() },
    { id: "n2_finish", typename: N2FinishScenario.getTypeName() },
    { id: "n3_comfort_between_runs", typename: N3ComfortScenario.getTypeName() },
    { id: "p1_debrief_layout", typename: P1DebriefLayoutScenario.getTypeName() },
    { id: "p2_field_signature", typename: P2FieldSignatureScenario.getTypeName() },
    { id: "p3_design_system", typename: P3DesignSystemScenario.getTypeName() },
    { id: "r4_replay", typename: R4ReplayScenario.getTypeName() },
  ]
}
