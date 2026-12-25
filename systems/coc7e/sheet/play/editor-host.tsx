"use client";

import { createPlayEditorHost, type OpenPlayEditor } from "@skald/sheet-sdk/modules/character/ui/play/shell/editor-host";
import type { VitalId } from "./vitals-model";

/** What an edit-mode tap opens: one editor at a time. */
export type CocEditRequest =
  | { kind: "skill"; id: string }
  | { kind: "characteristics"; focus?: string }
  | { kind: "vital"; vital: VitalId }
  | { kind: "occupation" }
  | { kind: "weapon"; id: string }
  | { kind: "addWeapon" };

/**
 * Opens an editor. In play mode only a request marked `fromPlay` opens (a roll dialog's ✎); a play-mode tap never edits.
 */
export type OpenCocEditor = OpenPlayEditor<CocEditRequest>;

// The editors are the edit-only chunk: they load when edit mode starts, never with a play load.
const host = createPlayEditorHost<CocEditRequest, typeof import("./edit/editors")>(
  () => import("./edit/editors"),
  (module) => module.EditorDialog,
);

/** Opens an editor; outside the host (a test without one) it does nothing. */
export const useOpenCocEditor: () => OpenCocEditor = host.useOpenEditor;
export const preloadCocEditors = host.preload;

/** The tabs' edit panels, from the same edit-only chunk. */
export const EditPanels = {
  SkillsHeader: host.lazyPart((module) => module.SkillsEditHeader),
  OccupationTemplate: host.lazyPart((module) => module.OccupationTemplatePanel),
  Combat: host.lazyPart((module) => module.CombatEditPanel),
  Investigator: host.lazyPart((module) => module.InvestigatorEditPanel),
  BackstoryExtras: host.lazyPart((module) => module.BackstoryEditExtras),
};

/**
 * Holds the open editor for the play view. Edit mode loads the editor chunk ahead, so the first
 * tap opens at once.
 */
export const CocEditorHost = host.EditorHost;
