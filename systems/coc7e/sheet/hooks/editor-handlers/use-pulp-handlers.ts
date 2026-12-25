import { useCallback } from "react";
import type { EditorHandler } from "@skald/sheet-sdk/modules/sheet-schema";
import type { SkillPointAllocation, UseCoC7eHandlersOptions } from "@skald/system-coc7e/public/types";
import { normalizeCoc7eSkillIds } from "../../../index";
import type { Coc7eFamilyData } from "@skald/system-coc7e/public/family-data";

export function usePulpHandlers(
  family: Coc7eFamilyData,
  {
    onOpenArchetypeSkillsModal,
    onOpenTalentsModal,
  }: UseCoC7eHandlersOptions,
) {
  const onPulpHpChange: EditorHandler = useCallback((data, setData) => {
    const hp = data.hp as { current: number; max: number } | undefined;
    const con = (data.con as { value: number })?.value || 0;
    const siz = (data.siz as { value: number })?.value || 0;
    const pulpSettings = data.pulpSettings as { pulpHp: boolean } | undefined;

    if (!hp) return;

    const isPulpEnabled = pulpSettings?.pulpHp || false;
    const baseMax = Math.floor((con + siz) / 10);

    if (isPulpEnabled) {
      if (hp.current === baseMax) {
        setData((prev) => ({
          ...prev,
          hp: { ...hp, current: baseMax * 2 },
        }));
      }
    } else {
      if (hp.current === baseMax * 2) {
        setData((prev) => ({
          ...prev,
          hp: { ...hp, current: baseMax },
        }));
      }
    }
  }, []);

  const onPowChange: EditorHandler = useCallback((data, setData) => {
    const pow = data.pow as { value: number } | undefined;
    const san = data.san as { current: number; max: number } | undefined;

    if (!pow || !san) return;

    if (san.current === san.max) {
      setData((prev) => ({
        ...prev,
        san: { ...san, current: pow.value },
      }));
    }
  }, []);

  // ============================================================================
  // Handlers: Archetype
  // ============================================================================

  const parseCoreCharacteristic = useCallback((coreChar: string): string[] => {
    return coreChar.split(/\s+or\s+/i).map((s) => s.trim().toUpperCase());
  }, []);

  const onUseArchetypeChange: EditorHandler = useCallback((data, setData) => {
    const pulpSettings = data.pulpSettings as
      | { useArchetype?: boolean }
      | undefined;
    const isEnabled = pulpSettings?.useArchetype ?? false;

    if (!isEnabled) {
      setData((prev) => ({
        ...prev,
        pulpSettings: {
          ...(prev.pulpSettings as Record<string, unknown>),
          archetype: "",
        },
        archetypeInfo: null,
      }));
    }
  }, []);

  const onArchetypeChange: EditorHandler = useCallback(
    (data, setData) => {
      const pulpSettings = data.pulpSettings as
        | { archetype?: string; coreCharChoice?: string }
        | undefined;
      const archetypeId = pulpSettings?.archetype;
      const previousArchetypeId = (
        data.archetypeInfo as { id?: string } | undefined
      )?.id;

      if (!archetypeId) {
        setData((prev) => {
          const prevSkillPoints = prev.skillPoints as
            | SkillPointAllocation
            | undefined;
          return {
            ...prev,
            archetypeLabel: "",
            archetypeInfo: null,
            archetypeSkills: [],
            selectedArchetypeSkills: [],
            skillPoints: {
              occupationTotal: prevSkillPoints?.occupationTotal ?? 0,
              occupationUsed: prevSkillPoints?.occupationUsed ?? 0,
              interestTotal: prevSkillPoints?.interestTotal ?? 0,
              interestUsed: prevSkillPoints?.interestUsed ?? 0,
              bonusTotal: 0,
              bonusUsed: 0,
            },
            pulpSettings: {
              ...(prev.pulpSettings as Record<string, unknown>),
              coreCharChoice: "",
            },
          };
        });
        return;
      }

      const archetype = family.archetypes.find((a) => a.id === archetypeId);

      if (!archetype) {
        setData((prev) => {
          const prevSkillPoints = prev.skillPoints as
            | SkillPointAllocation
            | undefined;
          return {
            ...prev,
            archetypeInfo: null,
            archetypeSkills: [],
            selectedArchetypeSkills: [],
            skillPoints: {
              occupationTotal: prevSkillPoints?.occupationTotal ?? 0,
              occupationUsed: prevSkillPoints?.occupationUsed ?? 0,
              interestTotal: prevSkillPoints?.interestTotal ?? 0,
              interestUsed: prevSkillPoints?.interestUsed ?? 0,
              bonusTotal: 0,
              bonusUsed: 0,
            },
          };
        });
        return;
      }

      const coreCharOptions = parseCoreCharacteristic(
        archetype.coreCharacteristic,
      );
      const hasChoice = coreCharOptions.length > 1;
      const selectedCoreChar = hasChoice ? "" : coreCharOptions[0];

      // 新的資料結構：skills 是 { fixed, choices, personal }
      // 固定技能自動選中，choices 需要用戶從 Modal 選擇
      const fixedSkills = normalizeCoc7eSkillIds(
        archetype.skills.fixed || [],
        family.slug,
      );

      setData((prev) => {
        const shouldClearChoice = previousArchetypeId !== archetypeId;
        const prevSkillPoints = prev.skillPoints as
          | SkillPointAllocation
          | undefined;

        return {
          ...prev,
          // 儲存原型標籤名稱供角色卡顯示
          archetypeLabel: archetype.name,
          archetypeInfo: {
            id: archetype.id,
            name: archetype.name,
            coreCharacteristic: archetype.coreCharacteristic,
            coreCharOptions,
            hasChoice,
            selectedCoreChar,
            skills: archetype.skills,
            traits: archetype.traits,
            recommendedTalent: archetype.recommendedTalent,
          },
          // archetypeSkills 現在存放所有可用原型技能點的技能 ID
          // 固定技能自動加入，choices 選擇的技能也會加入
          archetypeSkills: fixedSkills,
          // selectedArchetypeSkills 存放用戶從 choices 中選擇的技能
          selectedArchetypeSkills: [],
          skillPoints: {
            occupationTotal: prevSkillPoints?.occupationTotal ?? 0,
            occupationUsed: prevSkillPoints?.occupationUsed ?? 0,
            interestTotal: prevSkillPoints?.interestTotal ?? 0,
            interestUsed: prevSkillPoints?.interestUsed ?? 0,
            bonusTotal: 100,
            bonusUsed: 0,
          },
          pulpSettings: {
            ...(prev.pulpSettings as Record<string, unknown>),
            coreCharChoice: shouldClearChoice
              ? ""
              : (prev.pulpSettings as Record<string, unknown>)
                  ?.coreCharChoice || "",
          },
        };
      });
    },
    [parseCoreCharacteristic, family],
  );

  const onCoreCharChoiceChange: EditorHandler = useCallback((data, setData) => {
    const pulpSettings = data.pulpSettings as
      | { coreCharChoice?: string }
      | undefined;
    const coreCharChoice = pulpSettings?.coreCharChoice;
    const archetypeInfo = data.archetypeInfo as
      | { coreCharOptions?: string[] }
      | undefined;

    if (!coreCharChoice || !archetypeInfo) return;

    setData((prev) => ({
      ...prev,
      archetypeInfo: {
        ...(prev.archetypeInfo as Record<string, unknown>),
        selectedCoreChar: coreCharChoice,
      },
    }));
  }, []);

  const openArchetypeSkillsModal: EditorHandler = useCallback(
    (data, setData) => {
      onOpenArchetypeSkillsModal?.(data, setData);
    },
    [onOpenArchetypeSkillsModal],
  );

  const openTalentsModal: EditorHandler = useCallback(
    (data, setData) => {
      onOpenTalentsModal?.(data, setData);
    },
    [onOpenTalentsModal],
  );

  return {
    onPulpHpChange,
    onPowChange,
    onUseArchetypeChange,
    onArchetypeChange,
    onCoreCharChoiceChange,
    openArchetypeSkillsModal,
    openTalentsModal,
  };
}
