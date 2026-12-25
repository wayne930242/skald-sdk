"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { StatTile, StatTileGrid, type StatTileModel } from "@skald/sheet-sdk/modules/character/ui/play/vitals/stat-tile-grid";
import { useRollAction } from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";
import { useFieldRollGesture } from "@skald/sheet-sdk/modules/rolls/ui/field/use-field-roll-gesture";
import { numeric, objectValue } from "../../domain/play/vitals";
import { CocRollActionsContext, type CocRollActions } from "../roll-options/roll-actions";
import { preloadCocEditors, useOpenCocEditor } from "./editor-host";
import { useCocInteraction } from "./interaction";
import { useCocPlay } from "./play-context";

const ATTRIBUTES = ["str", "con", "siz", "dex", "app", "int", "pow", "edu"] as const;
interface AttributeTileModel extends StatTileModel {
  id: (typeof ATTRIBUTES)[number];
  name: string;
}

const preloadEditors = () => void preloadCocEditors().catch(() => {});

function PlayAttribute({ marker, tile }: { marker: string; tile: AttributeTileModel }) {
  const t = useTranslations("cocPlay.attributes");
  const { id, name, value } = tile;
  const { values, editable } = useCocPlay();
  const action = useRollAction(values, `{{#coc[@${id}]}}`, name, { rollKey: id });
  const { hasOptions, buttonProps, dialog } = useFieldRollGesture(action, name);
  const open = useOpenCocEditor();
  // The long-press dialog's pencil opens the editor at this characteristic.
  const rollActions = useMemo<CocRollActions | null>(() => editable
    ? { edit: () => open({ kind: "characteristics", focus: id }, { fromPlay: true }), prepareEdit: preloadEditors }
    : null, [editable, open, id]);
  if (!action.canRoll) return <StatTile marker={marker} tile={tile} />;
  return (
    <>
      <StatTile marker={marker} tile={{ ...tile, roll: { label: t("roll", { name, value }), hasOptions, buttonProps } }} />
      <CocRollActionsContext.Provider value={rollActions}>{dialog}</CocRollActionsContext.Provider>
      {action.dialog}
    </>
  );
}

/** The eight characteristics: tapping a tile rolls in play mode and edits it in edit mode. */
export function AttributesPanel({ className }: { className?: string }) {
  const t = useTranslations("cocPlay.attributes");
  const attr = useTranslations("attr");
  const { data } = useCocPlay();
  const open = useOpenCocEditor();
  const editing = useCocInteraction().mode === "edit";
  const tiles = ATTRIBUTES.map((id): AttributeTileModel => {
    const abbr = id.toUpperCase();
    const name = attr(abbr as "STR");
    const value = numeric(objectValue(data[id])?.value) ?? numeric(data[id]) ?? 0;
    return {
      id, name, value, label: t("label", { name, abbr }), sub: `${Math.floor(value / 2)} | ${Math.floor(value / 5)}`,
      edit: editing ? { label: t("edit", { name, value }), open: () => open({ kind: "characteristics", focus: id }) } : undefined,
    };
  });
  return <StatTileGrid marker="coc" title={t("title")} hint={editing ? t("editHint") : t("hint")} className={className}
    tiles={tiles} Tile={editing ? undefined : PlayAttribute} />;
}
