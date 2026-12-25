"use client";

import type { ComponentType } from "react";
import type { CocEditRequest } from "../editor-host";
import { CharacteristicsEditor } from "./characteristics-editor";
import { EditCatalog } from "./edit-messages";
import { BackstoryEditExtras as Backstory, InvestigatorEditPanel as Investigator } from "./investigator-panel";
import { OccupationEditor } from "./occupation-editor";
import { OccupationTemplatePanel as OccupationTemplate } from "./occupation-template-panel";
import { SkillEditor, SkillsEditHeader as SkillsHeader } from "./skill-editor";
import { VitalEditor } from "./vital-editor";
import { AddWeaponDialog, CombatEditPanel as Combat, WeaponEditor } from "./weapon-editor";

/** An edit-only part, inside the editors' labels. */
function withCatalog<P extends object>(Inner: ComponentType<P>) {
  function Wrapped(props: P) {
    return (
      <EditCatalog>
        <Inner {...props} />
      </EditCatalog>
    );
  }
  return Wrapped;
}

/**
 * The play view's edit-only chunk: every editor an edit-mode tap opens, and the edit
 * panels of the tabs. It loads when edit mode starts, never with a play load.
 */
function Editor({ request, onClose, onOpen }: {
  request: CocEditRequest;
  onClose: () => void;
  onOpen: (request: CocEditRequest) => void;
}) {
  switch (request.kind) {
    case "skill":
      return <SkillEditor key={request.id} id={request.id} onClose={onClose} />;
    case "characteristics":
      return <CharacteristicsEditor focus={request.focus} onClose={onClose} />;
    case "vital":
      return <VitalEditor key={request.vital} vital={request.vital} onClose={onClose} />;
    case "occupation":
      return <OccupationEditor onClose={onClose} />;
    case "weapon":
      return <WeaponEditor key={request.id} id={request.id} onClose={onClose} />;
    case "addWeapon":
      return <AddWeaponDialog onClose={onClose} onOpen={(id) => onOpen({ kind: "weapon", id })} />;
  }
}

export const EditorDialog = withCatalog(Editor);
export const SkillsEditHeader = withCatalog(SkillsHeader);
export const OccupationTemplatePanel = withCatalog(OccupationTemplate);
export const CombatEditPanel = withCatalog(Combat);
export const InvestigatorEditPanel = withCatalog(Investigator);
export const BackstoryEditExtras = withCatalog(Backstory);
