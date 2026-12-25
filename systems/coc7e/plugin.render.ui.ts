import type { Field } from "@skald/types/schema";
import { defineFieldRenderer, defineRowSelector, type SystemPluginRenderUi } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { resolveActionTooltip } from "./sheet/action-tooltip";
import { CocRollControl } from "./sheet/coc-roll-control";
import { CoC7AttributeInput } from "./sheet/coc7-attribute-input";
import { pulpAdjustedMax } from "./sheet/pulp-hp";
import { CocArmorFieldRenderer } from "./sheet/renderers/coc-armor-field";
import { CocAssetsInfoFieldRenderer } from "./sheet/renderers/coc-assets-info-field";
import { CocSkillFieldRenderer } from "./sheet/renderers/coc-skill-field";
import { CocSkillListFieldRenderer } from "./sheet/renderers/coc-skill-list-field";
import { CocTalentDisplayFieldRenderer } from "./sheet/renderers/coc-talent-display-field";
import { CocTrackedResourceFieldRenderer } from "./sheet/renderers/coc-tracked-resource-field";
import { CocWeaponListFieldRenderer } from "./sheet/renderers/coc-weapon-list-field";
import { loadCocRollOptions } from "./sheet/roll-options/load";
import { cocSkillListSelector } from "./sheet/skill-list/row-selector";

function isIntegerTextField(field: Field) {
  return (field.type === "computed" && field.id === "damageBonus") ||
    (field.type === "text" && (field.id === "yearFounded" || field.placeholder === "sheetUi.assetValuePlaceholder"));
}

export const coc7eFamilyPluginRenderUi: SystemPluginRenderUi = {
  integerTextFields: { coc7e: isIntegerTextField, "coc7e-kc": isIntegerTextField },
  fieldRenderers: [
    defineFieldRenderer("coc-armor", CocArmorFieldRenderer),
    defineFieldRenderer("coc-assets-info", CocAssetsInfoFieldRenderer),
    defineFieldRenderer("coc-skill", CocSkillFieldRenderer),
    defineFieldRenderer("coc-skill-list", CocSkillListFieldRenderer),
    defineFieldRenderer("coc-talent-display", CocTalentDisplayFieldRenderer),
    defineFieldRenderer("coc-tracked-resource", CocTrackedResourceFieldRenderer),
    defineFieldRenderer("coc-weapon-list", CocWeaponListFieldRenderer),
  ],
  rowSelectors: [defineRowSelector("coc-skill-list", cocSkillListSelector)],
  rollControls: { coc7: CocRollControl },
  // One CoC dialog for every coc7 roll: difficulty and bonus dice where the roll takes
  // them, and 送到 in a table, which is why the roll desk has no standing audience picker for CoC.
  rollOptions: { coc7: { withBonusDice: loadCocRollOptions, otherRolls: loadCocRollOptions, perRollAudience: true } },
  legacySheet: {
    fractionalAttributeInput: CoC7AttributeInput,
    resolveActionTooltip,
    adjustResourceMax: pulpAdjustedMax,
  },
};
