import { namesByShape, type StoredPart, type StoredWordsLoader } from "@skald/sheet-sdk/modules/systems/ui/stored-words";
import { withFateRuleNames } from "../domain/custom";
import { fateRecord } from "../domain/normalize";
import { loadFatePresetCatalog, loadFatePresetLabels, resolveFateRules, type FatePresetAxis, type FatePresetLabels } from "../domain/presets";
import { FATE_OPTION_LABELS } from "../table-setup/messages";
import { readFateSheetPreset } from "./presets/sheet-state";

type Words = Record<string, string>;

const loadSheetWords = (locale: "en" | "zh-TW") => Promise.all(locale === "zh-TW"
  ? [import("@skald/system-fate/data/fate-condensed/messages/v2-play/zh-TW.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-harm/zh-TW.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-stunts/zh-TW.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-session/zh-TW.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-presets/zh-TW.json")] as const
  : [import("@skald/system-fate/data/fate-condensed/messages/v2-play/en.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-harm/en.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-stunts/en.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-session/en.json"), import("@skald/system-fate/data/fate-condensed/messages/v2-presets/en.json")] as const);

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** What the Fate sheet calls its aspects, skills and stunts, and what it keeps under `fateV2`. */
export const loadFateStoredWords: StoredWordsLoader = async ({ locale, message }) => {
  const lang = locale === "zh-TW" ? "zh-TW" : "en";
  const [[playFile, harmFile, stuntsFile, sessionFile, presetsFile], catalog, labels] = await Promise.all([loadSheetWords(lang), loadFatePresetCatalog(), loadFatePresetLabels(lang)]);
  const { held } = playFile.default.fatePlay;
  const harm = harmFile.default.fateHarm;
  const stunts = stuntsFile.default;
  const session = sessionFile.default;
  const recipe = presetsFile.default.fatePresets;
  const axis = (id: string) => (recipe.axis as Words)[id];

  /** The card's own definitions name their skills, conditions and scale tiers. */
  const ruleNames = ({ data }: StoredPart): FatePresetLabels => {
    try {
      return withFateRuleNames(labels, resolveFateRules(catalog, readFateSheetPreset(data)).rules);
    } catch {
      return labels;
    }
  };
  const skill = (id: string, part: StoredPart) => ruleNames(part).skills[id] ?? message(`skill.${id}`);
  const aspectKind = (kind: string) => message(`aspect.${kind}`);
  const consequence = (key: string) => message(`field.${key}Consequence`);
  const parts = (shape: string, words: Words) => Object.fromEntries(Object.entries(words).map(([key, word]) => [`${shape}>${key}`, word]));

  return {
    name: namesByShape({
      "aspects>aspects": "",
      "aspects>aspects>#": (id, { value }) => {
        const row = fateRecord(value);
        const permanent = aspectKind(id) ?? (id.startsWith("freeAspect") ? message("field.freeAspect") : undefined);
        return text(row.labelOverride) || permanent || text(row.text) || aspectKind(text(row.kind));
      },
      ...parts("aspects>aspects>#", { kind: held.kind, text: held.text, freeInvokes: held.invokes, secret: playFile.default.fatePlay.aspects.hidden, labelOverride: stunts.name }),
      "skills>skills": "",
      "skills>skills>#": (id, part) => {
        const row = fateRecord(part.value);
        return (row.isCustomName === true ? text(row.name) : "") || skill(id, part) || text(row.name) || undefined;
      },
      "skills>skills>#>level": message("fateOptions.columns.rank"),
      "skills>skills>#>name": stunts.name,
      "stunts>stunts": "",
      "stunts>stunts>#": (_, { value }) => text(fateRecord(value).title) || text(fateRecord(value).customText) || stunts.name,
      ...parts("stunts>stunts>#", {
        title: stunts.name, customText: stunts.text, templateText: stunts.text, because: stunts.text, effect: stunts.text, limit: stunts.text,
        skillId: stunts.skill, skill: stunts.skill, action: stunts.action, oncePerSession: stunts.once, usedSessionId: stunts.used,
      }),
      fateV2: "",
      "fateV2>refresh": message("field.refresh"),
      "fateV2>refresh>earned": session.milestones,
      "fateV2>refresh>*": "",
      "fateV2>harm": "",
      "fateV2>harm>unifiedStress": harm.stress,
      "fateV2>harm>consequences": harm.consequences,
      "fateV2>harm>consequences>*": consequence,
      "fateV2>harm>extraMild": message("field.extraMildConsequence"),
      "fateV2>harm>extraMild>*": (track) => message(`field.${track}Stress`),
      "fateV2>harm>extraMild>*>text": "",
      "fateV2>harm>extreme": harm.extremeText,
      "fateV2>harm>extreme>text": "",
      "fateV2>harm>conditions": harm.conditions,
      "fateV2>harm>conditions>*": (id, part) => ruleNames(part).conditions[id],
      "fateV2>harm>conditions>*>text": "",
      "fateV2>gear": harm.gear,
      ...parts("fateV2>gear", { weapon: harm.weapon, armor: harm.armor, scaleTierId: harm.scale }),
      "fateV2>milestones": session.milestones,
      "fateV2>ledger": session.ledger,
      // The sheet has the words only at the start of a line of values: "Banked skill points: {points}. …"
      "fateV2>bankedSkillRanks": session.bank.split(/[:：]/)[0],
      "fateV2>preset": recipe.open,
      ...parts("fateV2>preset", { id: "", selection: "", overrides: "", custom: "" }),
      "fateV2>preset>selection>*": axis,
      "fateV2>preset>custom>*": axis,
      ...parts("fateV2>preset>overrides", { pointBudget: recipe.budget, pointCap: recipe.cap }),
    }),
    text(part) {
      const { path, value } = part;
      if (typeof value !== "string" || value === "") return undefined;
      const key = path.at(-1);
      if (path[0] === "aspects" && key === "kind") return aspectKind(value);
      if (path[0] === "stunts" && key === "skillId") return skill(value, part);
      if (path[0] === "stunts" && key === "action") return message(`action.${value}`);
      if (path[1] === "preset" && key === "id") return labels.presets[value];
      if (path[1] === "preset" && path[2] === "selection") return labels[FATE_OPTION_LABELS[key as FatePresetAxis]]?.[value];
      if (key === "scaleTierId") return ruleNames(part).scaleTiers[value];
      return undefined;
    },
  };
};
