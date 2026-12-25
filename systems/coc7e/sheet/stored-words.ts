import { namesByShape, type StoredWordsLoader } from "@skald/sheet-sdk/modules/systems/ui/stored-words";

/** What an Investigator's sheet calls the values its editors keep beside the fields. */
export const loadCocStoredWords: StoredWordsLoader = async ({ message }) => {
  const spending = message("sheet.assetsInfo.spending");
  const lifeEvent = message("field.lifeEvent");
  const generalPackage = message("field.generalPackage");
  const agentType = message("field.agentType");
  return {
    name: namesByShape({
      spendingLevel: spending,
      "assetsInfo>spendingLevel": spending,
      cash: message("sheet.assetsInfo.cash"),
      "armor>shieldType2": message("field.shieldType"),
      "armor>shieldValue2": message("field.shieldValue"),
      skillPoints: message("field.packageSkillPoints"),
      "skillPoints>occupationTotal": message("toolbar.occupationPoints"),
      "skillPoints>occupationUsed": message("toolbar.occupationPoints"),
      "skillPoints>interestTotal": message("toolbar.interestPoints"),
      "skillPoints>interestUsed": message("toolbar.interestPoints"),
      "skillPoints>bonusTotal": message("toolbar.bonusPoints"),
      "skillPoints>bonusUsed": message("toolbar.bonusPoints"),
      skillAllocations: message("field.skills"),
      "skillAllocations>#": (id, { value }) => {
        const { specializationName, name } = (value ?? {}) as { specializationName?: string; name?: string };
        return specializationName || message(`skill.${id}`) || (name?.includes("{{") ? undefined : name);
      },
      occupationalSkills: message("field.occupationSkills"),
      archetypeInfo: message("field.archetype"),
      selectedArchetypeSkills: message("field.archetypeSkills"),
      pulpSettings: "",
      experienceSettings: "",
      "experienceSettings>generalPackageSkillPoints": generalPackage,
      "experienceSettings>generalPackageSkills": generalPackage,
      "experienceSettings>generalPackageSkillsDef": generalPackage,
      "experienceSettings>agentTypeSkillPoints": agentType,
      "experienceSettings>agentTypeSkills": agentType,
      "experienceSettings>agentTypeSkillsDef": agentType,
      "ageAdjustment>*": "",
      lifeEventState: lifeEvent,
      "lifeEventState>*": "",
    }),
    text: ({ path, value }) => (path[0] === "occupationalSkills" || path[0] === "selectedArchetypeSkills") && typeof value === "string"
      ? message(`skill.${value}`) : undefined,
  };
};
