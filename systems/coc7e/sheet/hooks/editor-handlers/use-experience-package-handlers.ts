import { useCallback } from "react";
import type { EditorHandler } from "@skald/sheet-sdk/modules/sheet-schema";
import type { UseCoC7eHandlersOptions } from "@skald/system-coc7e/public/types";
import { normalizeCoc7eSkillIds } from "../../../index";
import type { Coc7eFamilyData } from "@skald/system-coc7e/public/family-data";

export function useExperiencePackageHandlers(
  family: Coc7eFamilyData,
  { onOpenGeneralPackageSkillsModal, onOpenAgentTypeSkillsModal }: UseCoC7eHandlersOptions,
) {
  const experiencePackages = family.experiencePackages;

  const onGeneralPackageChange: EditorHandler = useCallback(
    (data, setData) => {
      const packageId = (data.experienceSettings as Record<string, unknown>)
        ?.generalPackage as string | undefined;

      if (!packageId) {
        setData((prev) => ({
          ...prev,
          experiencePackageLabel: "",
          experienceSettings: {
            ...(prev.experienceSettings as Record<string, unknown>),
            generalPackageSkillPoints: 0,
            generalPackageSkills: [],
          },
        }));
        return;
      }

      const pkg = experiencePackages.generalPackages.find(
        (p) => p.id === packageId,
      );
      if (!pkg) return;

      setData((prev) => ({
        ...prev,
        // 儲存經驗包標籤名稱供角色卡顯示
        experiencePackageLabel: pkg.name,
        experienceSettings: {
          ...(prev.experienceSettings as Record<string, unknown>),
          generalPackageSkillPoints: pkg.skillPoints,
          generalPackageSkills: normalizeCoc7eSkillIds(
            pkg.skills.fixed || [],
            family.slug,
          ),
          generalPackageSkillsDef: pkg.skills,
        },
      }));
    },
    [experiencePackages, family],
  );

  const onAgentTypeChange: EditorHandler = useCallback(
    (data, setData) => {
      const packageId = (data.experienceSettings as Record<string, unknown>)
        ?.agentType as string | undefined;

      if (!packageId) {
        setData((prev) => ({
          ...prev,
          agentTypeLabel: "",
          experienceSettings: {
            ...(prev.experienceSettings as Record<string, unknown>),
            agentTypeSkillPoints: 0,
            agentTypeSkills: [],
          },
        }));
        return;
      }

      const pkg = experiencePackages.agentTypes.find((p) => p.id === packageId);
      if (!pkg) return;

      setData((prev) => ({
        ...prev,
        // 儲存特工類型標籤名稱供角色卡顯示
        agentTypeLabel: pkg.name,
        experienceSettings: {
          ...(prev.experienceSettings as Record<string, unknown>),
          agentTypeSkillPoints: pkg.skillPoints,
          agentTypeSkills: normalizeCoc7eSkillIds(
            pkg.skills.fixed || [],
            family.slug,
          ),
          agentTypeSkillsDef: pkg.skills,
        },
      }));
    },
    [experiencePackages, family],
  );

  const openGeneralPackageSkillsModal: EditorHandler = useCallback(
    (data, setData) => {
      onOpenGeneralPackageSkillsModal?.(data, setData);
    },
    [onOpenGeneralPackageSkillsModal],
  );

  const openAgentTypeSkillsModal: EditorHandler = useCallback(
    (data, setData) => {
      onOpenAgentTypeSkillsModal?.(data, setData);
    },
    [onOpenAgentTypeSkillsModal],
  );

  return {
    onGeneralPackageChange,
    onAgentTypeChange,
    openGeneralPackageSkillsModal,
    openAgentTypeSkillsModal,
  };
}
