"use client";

import { useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { OccupationSkillsSelector } from "../occupation-skills/occupation-skills-selector";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@skald/sheet-sdk/components/ui/dialog";
import type { OccupationSkillsDef, PackageSkillsModalContext } from "../types";
import type { ExperiencePackagesData, ExperiencePackage } from "@skald/system-coc7e/public/types";

function getGeneralPackage(
  experiencePackages: ExperiencePackagesData,
  id: string,
): ExperiencePackage | null {
  return (
    experiencePackages.generalPackages.find((pkg) => pkg.id === id) || null
  );
}

function getAgentType(
  experiencePackages: ExperiencePackagesData,
  id: string,
): ExperiencePackage | null {
  return experiencePackages.agentTypes.find((pkg) => pkg.id === id) || null;
}

export function useExperiencePackageDialogs(experiencePackagesData: ExperiencePackagesData) {
  const tGeneralPackageModal = useTranslations("generalPackageModal");
  const tAgentTypeModal = useTranslations("agentTypeModal");

  const [isGeneralPackageModalOpen, setIsGeneralPackageModalOpen] =
    useState(false);
  const [isAgentTypeModalOpen, setIsAgentTypeModalOpen] = useState(false);
  const [generalPackageModalContext, setGeneralPackageModalContext] =
    useState<PackageSkillsModalContext | null>(null);
  const [agentTypeModalContext, setAgentTypeModalContext] =
    useState<PackageSkillsModalContext | null>(null);

  const handleOpenGeneralPackageSkillsModal = useCallback(
    (
      data: Record<string, unknown>,
      setData: (
        updater:
          | Record<string, unknown>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      ) => void,
    ) => {
      const experienceSettings = data.experienceSettings as
        | Record<string, unknown>
        | undefined;
      const packageId = experienceSettings?.generalPackage as
        | string
        | undefined;

      if (!packageId) return;

      const pkg = getGeneralPackage(experiencePackagesData, packageId);
      if (!pkg) return;

      const selectedSkills =
        (experienceSettings?.generalPackageSkills as string[] | undefined) ||
        [];

      setGeneralPackageModalContext({
        packageId,
        packageName: pkg.name,
        selectedSkills,
        skillsDef: pkg.skills as OccupationSkillsDef,
        setData,
      });
      setIsGeneralPackageModalOpen(true);
    },
    [experiencePackagesData],
  );

  const handleOpenAgentTypeSkillsModal = useCallback(
    (
      data: Record<string, unknown>,
      setData: (
        updater:
          | Record<string, unknown>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      ) => void,
    ) => {
      const experienceSettings = data.experienceSettings as
        | Record<string, unknown>
        | undefined;
      const packageId = experienceSettings?.agentType as string | undefined;

      if (!packageId) return;

      const pkg = getAgentType(experiencePackagesData, packageId);
      if (!pkg) return;

      const selectedSkills =
        (experienceSettings?.agentTypeSkills as string[] | undefined) || [];

      setAgentTypeModalContext({
        packageId,
        packageName: pkg.name,
        selectedSkills,
        skillsDef: pkg.skills as OccupationSkillsDef,
        setData,
      });
      setIsAgentTypeModalOpen(true);
    },
    [experiencePackagesData],
  );

  const handleGeneralPackageSkillsChange = useCallback(
    (skills: string[]) => {
      if (!generalPackageModalContext) return;

      generalPackageModalContext.setData((prev) => ({
        ...prev,
        experienceSettings: {
          ...(prev.experienceSettings as Record<string, unknown>),
          generalPackageSkills: skills,
        },
      }));
      setGeneralPackageModalContext((ctx) =>
        ctx ? { ...ctx, selectedSkills: skills } : null,
      );
    },
    [generalPackageModalContext],
  );

  const handleAgentTypeSkillsChange = useCallback(
    (skills: string[]) => {
      if (!agentTypeModalContext) return;

      agentTypeModalContext.setData((prev) => ({
        ...prev,
        experienceSettings: {
          ...(prev.experienceSettings as Record<string, unknown>),
          agentTypeSkills: skills,
        },
      }));
      setAgentTypeModalContext((ctx) =>
        ctx ? { ...ctx, selectedSkills: skills } : null,
      );
    },
    [agentTypeModalContext],
  );

  const handleCloseGeneralPackageModal = useCallback(() => {
    setIsGeneralPackageModalOpen(false);
    setGeneralPackageModalContext(null);
  }, []);

  const handleCloseAgentTypeModal = useCallback(() => {
    setIsAgentTypeModalOpen(false);
    setAgentTypeModalContext(null);
  }, []);

  const generalPackageSkillsDialog = (
    <Dialog
      open={isGeneralPackageModalOpen}
      onOpenChange={(open) => !open && handleCloseGeneralPackageModal()}
    >
      <DialogContent size="xl" className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tGeneralPackageModal("title")}</DialogTitle>
          <DialogDescription>
            {generalPackageModalContext?.packageName &&
              tGeneralPackageModal("description", {
                name: generalPackageModalContext.packageName,
              })}
          </DialogDescription>
        </DialogHeader>

        {generalPackageModalContext?.skillsDef && (
          <OccupationSkillsSelector
            occupationSkills={generalPackageModalContext.skillsDef}
            selectedSkills={generalPackageModalContext.selectedSkills}
            onSelectionChange={handleGeneralPackageSkillsChange}
            editable
          />
        )}
      </DialogContent>
    </Dialog>
  );

  const agentTypeSkillsDialog = (
    <Dialog
      open={isAgentTypeModalOpen}
      onOpenChange={(open) => !open && handleCloseAgentTypeModal()}
    >
      <DialogContent size="xl" className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tAgentTypeModal("title")}</DialogTitle>
          <DialogDescription>
            {agentTypeModalContext?.packageName &&
              tAgentTypeModal("description", {
                name: agentTypeModalContext.packageName,
              })}
          </DialogDescription>
        </DialogHeader>

        {agentTypeModalContext?.skillsDef && (
          <OccupationSkillsSelector
            occupationSkills={agentTypeModalContext.skillsDef}
            selectedSkills={agentTypeModalContext.selectedSkills}
            onSelectionChange={handleAgentTypeSkillsChange}
            editable
          />
        )}
      </DialogContent>
    </Dialog>
  );

  return { handleOpenGeneralPackageSkillsModal, handleOpenAgentTypeSkillsModal, generalPackageSkillsDialog, agentTypeSkillsDialog };
}
