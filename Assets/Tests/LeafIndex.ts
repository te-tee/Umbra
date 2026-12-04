import { scenariosIndex } from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import { ScenarioMetadata } from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import { Rule1TubeSideHotterScenario } from "./Rule1TubeSideHotterScenario"
import { Rule2InverseSquareScenario } from "./Rule2InverseSquareScenario"
import { M2PedalBloomsFieldScenario } from "./M2PedalBloomsFieldScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    { id: "rule1_tube_side_hotter", typename: Rule1TubeSideHotterScenario.getTypeName() },
    { id: "rule2_inverse_square", typename: Rule2InverseSquareScenario.getTypeName() },
    { id: "m2_pedal_blooms_field", typename: M2PedalBloomsFieldScenario.getTypeName() },
  ]
}
