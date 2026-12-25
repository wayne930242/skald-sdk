"use client";

import { InlinePending } from "@skald/sheet-sdk/components/ui/inline-pending";
import * as React from "react";
import type {
  CocSkillListField,
  MasterSkillDef,
  SpecializationGroup,
} from "@skald/types/schema";
import {
  useSchema,
  useFieldBlur,
  useFieldValue,
  useFieldSetter,
} from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import {
  SkillListInput,
  skillDisplayName,
  skillTargetValue,
  type SkillPointsState,
} from "../skill-list/skill-list-input";
import type { SkillItemData } from "@skald/system-coc7e/public/types";
import { activeSpecializations, availableMasterSkills } from "../skill-list/available-skills";
import type { FieldRendererProps } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";
import { useSystemOptional } from "@skald/sheet-sdk/components/providers";
import { useRollHandler } from "@skald/sheet-sdk/modules/character/ui/renderer/hooks";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { resolveCocSkillItems } from "@skald/system-coc7e/public/coc-default-skills";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { useRollShortcutCharacterId, useRollShortcuts } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-shortcuts";
import { useRollGesture } from "@skald/sheet-sdk/modules/rolls/ui/dice/use-roll-gesture";
import { useDifficultySupported } from "@skald/sheet-sdk/modules/rolls/ui/hooks/use-difficulty-supported";
import { useCocRollOptions } from "../roll-options/use-coc-roll-options";
import { skillNameFallback } from "../../domain/skill-utils";
import type { RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";

export function CocSkillListFieldRenderer({
  field,
}: FieldRendererProps<CocSkillListField>) {
  const { resolveI18n, t } = useSchemaI18n();
  const system = useSystemOptional();
  const skillsData = useFieldValue<SkillItemData[]>(field.id);
  const setValue = useFieldSetter();
  const { editable, data, viewMode } = useSchema();
  const onBlur = useFieldBlur();
  const rollHandler = useRollHandler({ system: "coc7" });

  // Get skills master from system context
  const skillsMaster = system?.getSkillsMaster();

  // Get occupational skills, archetype skills, and skill points
  const occupationalSkills = (data.occupationalSkills as string[]) || [];
  const archetypeSkills = (data.archetypeSkills as string[]) || [];
  const skillPoints = data.skillPoints as SkillPointsState | undefined;

  // Get current era and map to skill master era ID
  const era = (data.era as string) || "1920s";
  const skillMasterEraId = system?.getEraMappingId(era) || era;

  // Get Pulp settings
  const pulpSettings = data.pulpSettings as
    | {
        pulpSkillLimit?: boolean;
        pulpSkills?: boolean;
      }
    | undefined;
  const maxSkillValue = pulpSettings?.pulpSkillLimit ? 495 : 99;
  const pulpSkillsEnabled = pulpSettings?.pulpSkills ?? false;

  // Get Dreamlands rule variant
  const ruleVariants = data.ruleVariants as
    | { dreamlands?: boolean }
    | undefined;
  const dreamlandsEnabled = ruleVariants?.dreamlands ?? false;

  // Live defaults while `skills` has never been stored, else the stored array
  // with era rules applied (shared with the stat-list selector)
  const skills: SkillItemData[] = React.useMemo(
    () =>
      system
        ? resolveCocSkillItems({
            defaultSkills: field.defaultSkills,
            stored: skillsData,
            data,
            system,
          })
        : [],
    [system, field.defaultSkills, skillsData, data],
  );

  // The master skills the picker can still add, and its specialization groups
  const availableSkills = React.useMemo(
    (): MasterSkillDef[] =>
      availableMasterSkills({
        skillsMaster,
        currentIds: new Set(skills.map((s) => s.id)),
        masterEraId: skillMasterEraId,
        pulpSkills: pulpSkillsEnabled,
        dreamlands: dreamlandsEnabled,
      }),
    [skills, skillMasterEraId, pulpSkillsEnabled, dreamlandsEnabled, skillsMaster],
  );
  const specializations: SpecializationGroup[] = React.useMemo(
    () => activeSpecializations(skillsMaster),
    [skillsMaster],
  );

  const handleSkillsChange = (newSkills: SkillItemData[]) => {
    setValue(field.id, newSkills);
  };

  // 擲骰結束（3D 動畫之後）才寫的勾要用「那時」的技能列表，不是按下按鈕那一刻的
  const latestSkills = React.useRef(skills);
  React.useEffect(() => {
    latestSkills.current = skills;
  }, [skills]);

  // 擲出達到成長條件時勾這個技能。只有可編輯、這個技能能成長、擲之前還沒勾，才給目標：
  // 撤銷因此不會清掉更早之前就勾好的，唯讀卡與看別人的卡也不會寫入
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const showImproved = field.showImproved !== false;
  const handleSkillRoll = React.useCallback(
    (
      skillName: string,
      targetValue: number,
      skill: SkillItemData,
      payload?: RollControlPayload,
    ) => {
      const tick = (improved: boolean) => {
        setValue(
          field.id,
          toPlainJson(
            latestSkills.current.map((item) =>
              item.id === skill.id ? { ...item, improved } : item,
            ),
          ),
        );
        onBlur?.();
      };
      const canTick =
        editable && showImproved && skill.canImprove !== false && !skill.improved;
      // 列與快捷鍵的獎懲骰、難度與對象只用在這一擲
      // CoC 最多兩顆獎勵骰或懲罰骰
      const bonusDice = Math.max(-2, Math.min(2, Math.trunc(payload?.bonusDice ?? 0)));
      rollHandler?.rollSkill(skillName, targetValue, {}, bonusDice ? { cocBonusDice: bonusDice } : {}, {
        difficulty: payload?.difficulty ?? "regular",
        ...(payload?.visibility && { visibility: payload.visibility }),
        rollKey: skill.id,
        improveTarget: canTick
          ? {
              mark: () => tick(true),
              unmark: () => tick(false),
              isMounted: () => mountedRef.current,
            }
          : undefined,
      });
    },
    [rollHandler, editable, showImproved, setValue, field.id, onBlur],
  );

  const shortcutId = useRollShortcutCharacterId();

  const handleSkillPointsChange = (newSkillPoints: SkillPointsState) => {
    setValue("skillPoints", newSkillPoints);
  };

  const categories = field.categories?.map((cat) => ({
    id: cat.id,
    label: resolveI18n(cat.label),
  }));

  // Fallback when SystemProvider is not present
  if (!system) {
    return (
      <InlinePending showLabel className="text-sm text-muted-foreground" label={t("sheetUi.loadingSkills")} />
    );
  }

  return (
    <>
      {shortcutId && rollHandler && <SkillShortcuts key={shortcutId} skills={skills} onRoll={handleSkillRoll} />}
      <SkillListInput
        skills={skills}
        onSkillsChange={handleSkillsChange}
        categories={categories}
        showBase={field.showBase !== false}
        showHalf={field.showHalf !== false}
        showFifth={field.showFifth !== false}
        showImproved={field.showImproved !== false}
        allowAdd={field.allowAdd !== false}
        allowRemove={field.allowRemove !== false}
        maxItems={field.maxItems}
        defaultBaseValue={field.defaultBaseValue || 1}
        editable={editable}
        layout={field.listLayout}
        occupationalSkills={occupationalSkills}
        archetypeSkills={archetypeSkills}
        skillPoints={skillPoints}
        onSkillPointsChange={handleSkillPointsChange}
        maxSkillValue={maxSkillValue}
        era={era}
        availableSkills={availableSkills}
        specializations={specializations || []}
        viewMode={viewMode}
        onSkillRoll={rollHandler ? handleSkillRoll : undefined}
      />
    </>
  );
}

/** The list offers even filtered-out skills, but never one hidden by the current era. */
function SkillShortcuts({ skills, onRoll }: {
  skills: SkillItemData[];
  onRoll: (name: string, value: number, skill: SkillItemData, payload?: RollControlPayload) => void;
}) {
  const { t } = useSchemaI18n();
  const [selected, setSelected] = React.useState<string>();
  const acceptsFallbackKey = skillNameFallback(useSystemOptional()?.getSkillsMaster());
  const rows = skills.filter(skill => !skill.hiddenByEra);
  const current = rows.find(skill => skill.id === selected);
  if (selected !== undefined && !current) setSelected(undefined);
  const targetValue = current && skillTargetValue(current);
  const options = useCocRollOptions({ targetValue, showBonusDice: true, showDifficulty: useDifficultySupported() });
  const gesture = useRollGesture({
    rollName: current ? skillDisplayName(t, current) : "", targetValue, ...options,
    onRoll: payload => {
      if (current) onRoll(skillDisplayName(t, current), skillTargetValue(current), current, payload);
    },
  });
  const open = gesture.openOptions;
  useRollShortcuts(rows.map(skill => {
    const label = skillDisplayName(t, skill);
    const value = skillTargetValue(skill);
    return {
      label, value, key: skill.id, acceptsFallbackKey, roll: () => onRoll(label, value, skill),
      adjust: open && (() => { setSelected(skill.id); open(); }),
    };
  }));
  return current ? gesture.dialog : null;
}
