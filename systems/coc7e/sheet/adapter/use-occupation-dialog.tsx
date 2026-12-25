"use client";

import { useState, useCallback, useMemo } from "react";
import { useMessages, useTranslations } from "next-intl";
import { OccupationSkillsSelector } from "../occupation-skills/occupation-skills-selector";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@skald/sheet-sdk/components/ui/dialog";
import type { OccupationSkillsDef, OccupationModalContext } from "../types";
import type { ParsedOccupation } from "@skald/system-coc7e/public/types";
import type { SkillItemData } from "@skald/types/schema";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { autoDetectOccupationSkillSelections, hydrateSpecializationNamesFromSelections } from "../occupation-skill-matching";
import { resolveOccupationSkillsDef } from "../occupation-skills-def";
import { resolveCurrentSkills } from "../effective-skills";
import { editionOf } from "../../domain/play/edition-of";
import { isOccupationOfEra } from "../../domain/constants";
import type { SheetAdapterInput } from "@skald/sheet-sdk/modules/character/ui/sheet-host/sheet-adapter-resolution";

function getParsedOccupation(
  occupations: ParsedOccupation[],
  name: string,
  era: string | undefined,
): ParsedOccupation | null {
  return (
    (era ? occupations.find((occ) => occ.name === name && isOccupationOfEra(occ.id, era)) : undefined) ||
    occupations.find((occ) => occ.name === name) ||
    null
  );
}

export function useOccupationDialog(system: SheetAdapterInput["system"]) {
  const tCommon = useTranslations("creditSettingsModal");
  const tOccupationModal = useTranslations("occupationSkillsModal");
  const tSkill = useTranslations("skill");
  const messages = useMessages() as Record<string, unknown>;

  const hasSkillTranslationKey = useCallback(
    (key: string): boolean => {
      const skillMessages = messages?.skill as Record<string, unknown> | undefined;
      return !!skillMessages && typeof skillMessages[key] === "string";
    },
    [messages],
  );

  const [isOccupationModalOpen, setIsOccupationModalOpen] = useState(false);
  const [modalContext, setModalContext] =
    useState<OccupationModalContext | null>(null);
  const [occupationDraftSkills, setOccupationDraftSkills] = useState<
    SkillItemData[]
  >([]);
  const [occupationDraftSelectedSkills, setOccupationDraftSelectedSkills] =
    useState<string[]>([]);
  const [occupationDraftLockedSkills, setOccupationDraftLockedSkills] =
    useState<string[]>([]);

  const handleOpenOccupationSkillsModal = useCallback(
    (
      data: Record<string, unknown>,
      setData: (
        updater:
          | Record<string, unknown>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      ) => void,
    ) => {
      const occupation = data.occupation as string | undefined;
      const customOccupationName = data.customOccupationName as
        | string
        | undefined;
      const occupationalSkills = data.occupationalSkills as
        | string[]
        | undefined;
      const skills = resolveCurrentSkills(data, system);

      const occupations = (system.gameData.occupations ||
        []) as ParsedOccupation[];
      const era = typeof data.era === "string" ? data.era : undefined;
      const parsed = occupation ? getParsedOccupation(occupations, occupation, era) : null;

      const occupationSpecializationSeeds = [
        ...(parsed?.skills?.fixed || []),
        ...((parsed?.skills?.choices || [])
          .filter((choice) => choice.type === "list")
          .flatMap((choice) => choice.options || [])),
      ].filter((skillId) => skillId.includes(":"));

      const hydrateSourceSkills = [
        ...(occupationalSkills || []),
        ...occupationSpecializationSeeds,
      ];

      const hydratedSkills = hydrateSpecializationNamesFromSelections(
        hydrateSourceSkills,
        skills,
        {
          localizeCanonicalSpecialization: (fullSkillId, fallbackName) => {
            if (!hasSkillTranslationKey(fullSkillId)) {
              return fallbackName;
            }
            try {
              const translated = tSkill(fullSkillId);
              if (
                translated &&
                !translated.startsWith("skill.") &&
                translated !== fullSkillId
              ) {
                return translated;
              }
            } catch {
              // ignore and use fallback
            }
            return fallbackName;
          },
          systemId: editionOf(system.schema),
        },
      );
      const autoDetectedSelections = autoDetectOccupationSkillSelections(
        occupationalSkills || [],
        hydratedSkills,
        parsed?.skills as OccupationSkillsDef | undefined,
        editionOf(system.schema),
      );
      if (typeof window !== "undefined") {
        const windowWithDebug = window as Window & {
          __COC7E_OCC_DEBUG__?: boolean;
        };
        const shouldDebug =
          windowWithDebug.__COC7E_OCC_DEBUG__ === true ||
          window.localStorage.getItem("debug:coc7e-occupation-skills") === "1";
        if (shouldDebug) {
          console.info("[coc7e:occupation-skill] modal-open", {
            occupation,
            occupationalSkills: occupationalSkills || [],
            hydrateSourceSkills,
            parsedSkillsDef: parsed?.skills || null,
            skillsBeforeHydrate: skills,
            skillsAfterHydrate: hydratedSkills,
            autoDetectedSelections,
          });
        }
      }

      setModalContext({
        occupation: occupation || "__custom__",
        era,
        customOccupationName,
        occupationalSkills: occupationalSkills || [],
        skills: hydratedSkills,
        setData,
      });
      setOccupationDraftSkills(hydratedSkills);
      setOccupationDraftSelectedSkills(autoDetectedSelections);
      setOccupationDraftLockedSkills(autoDetectedSelections);
      setIsOccupationModalOpen(true);
    },
    [system, tSkill, hasSkillTranslationKey],
  );

  const occupationSkillsDef = useMemo(() => {
    // Access occupationsParsed inside useMemo to satisfy exhaustive-deps
    const occupations = (system.gameData.occupations ||
      []) as ParsedOccupation[];
    return resolveOccupationSkillsDef(occupations, modalContext?.occupation, modalContext?.era);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- system.gameData is stable
  }, [modalContext?.occupation, modalContext?.era]);

  const handleOccupationSkillsChange = useCallback((skills: string[]) => {
    setOccupationDraftSelectedSkills(skills);
  }, []);

  const handleOccupationDraftSkillsChange = useCallback(
    (skills: SkillItemData[]) => {
      setOccupationDraftSkills(skills);
    },
    [],
  );

  const handleCloseOccupationModal = useCallback(() => {
    setIsOccupationModalOpen(false);
    setModalContext(null);
    setOccupationDraftSkills([]);
    setOccupationDraftSelectedSkills([]);
    setOccupationDraftLockedSkills([]);
  }, []);

  const handleApplyOccupationModal = useCallback(() => {
    if (!modalContext) return;

    modalContext.setData((prev) => ({
      ...prev,
      skills: occupationDraftSkills,
      occupationalSkills: occupationDraftSelectedSkills,
    }));

    setIsOccupationModalOpen(false);
    setModalContext(null);
    setOccupationDraftSkills([]);
    setOccupationDraftSelectedSkills([]);
    setOccupationDraftLockedSkills([]);
  }, [modalContext, occupationDraftSkills, occupationDraftSelectedSkills]);

  const dialog = (
    <Dialog
      open={isOccupationModalOpen}
      onOpenChange={(open) => !open && handleCloseOccupationModal()}
    >
      <DialogContent size="xl" className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tOccupationModal("title")}</DialogTitle>
          <DialogDescription>
            {modalContext?.occupation &&
              tOccupationModal("description", {
                occupation:
                  modalContext.occupation === "__custom__"
                    ? modalContext.customOccupationName?.trim() || ""
                    : modalContext.occupation,
              })}
          </DialogDescription>
        </DialogHeader>

        <OccupationSkillsSelector
          occupationSkills={occupationSkillsDef}
          selectedSkills={occupationDraftSelectedSkills}
          lockedSkillIds={occupationDraftLockedSkills}
          onSelectionChange={handleOccupationSkillsChange}
          currentSkills={occupationDraftSkills}
          onCurrentSkillsChange={handleOccupationDraftSkillsChange}
          editable
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={handleCloseOccupationModal}>
            {tCommon("cancel")}
          </Button>
          <Button onClick={handleApplyOccupationModal}>
            {tCommon("apply")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return { handleOpenOccupationSkillsModal, dialog };
}
