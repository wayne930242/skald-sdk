"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Briefcase } from "lucide-react";
import type { SkillsMaster } from "@skald/types/schema";
import { COC7E_CLASSIC_SLUG } from "@skald/types/system";
import { useLocale, useTranslations } from "next-intl";
import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { toPlainJson } from "@skald/sheet-sdk/lib/plain-json";
import { messagesLocale } from "@skald/sheet-sdk/modules/character/ui/play/messages";
import { SkillList } from "@skald/sheet-sdk/modules/character/ui/play/skills/skill-list";
import type { SkillRollProps } from "@skald/sheet-sdk/modules/character/ui/play/skills/skill-row";
import { useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";
import { useRollShortcutCharacterId, useRollShortcuts } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-shortcuts";
import { useRollAction } from "@skald/sheet-sdk/modules/rolls/ui/field/rollable-field";
import { useFieldRollGesture } from "@skald/sheet-sdk/modules/rolls/ui/field/use-field-roll-gesture";
import { getCoc7eFamilyData } from "../../data-access/family-data";
import { skillNameFallback } from "../../domain/skill-utils";
import { ALWAYS_OCCUPATIONAL, setOccupationMarks } from "../../domain/play/occupation-marks";
import { COC_PLAY_PATHS as paths } from "../../domain/play/paths";
import { buildPlayModel, PLAY_SKILL_FILTERS, type PlaySkillFilter, type PlaySkillRow } from "../../domain/play/play-model";
import { readPath } from "../../domain/play/vitals";
import { CocRollActionsContext, type CocRollActions } from "../roll-options/roll-actions";
import { DevelopmentEntry } from "./development-entry";
import { EditPanels, preloadCocEditors, useOpenCocEditor } from "./editor-host";
import { useCocInteraction } from "./interaction";
import { useCocPlay } from "./play-context";
import { useCocSheets } from "./play-sheets";

const preloadEditors = () => void preloadCocEditors().catch(() => {});
type ListRow = PlaySkillRow & { canMark: boolean };

/** A pending tick belongs to a sheet, not a filtered row. Leaving the scope retires its writer
 * even if the same player later returns to the same card and mode. Only a shortcut's writer
 * follows shortcut readiness: the first manual tick can itself make the sheet ready. */
export function useSkillWrites(shortcutId?: string) {
  const { model, data, editable, setField, system, slug, ownsCharacter } = useCocPlay();
  const { updateData, onBlur } = useSchemaStatic();
  const { mode } = useCocInteraction();
  const characterId = useRollOptional()?.characterId;
  const locale = useLocale();
  const scope = useMemo(() => ({ characterId, shortcutId, locale, slug, ownsCharacter, editable, mode }),
    [characterId, shortcutId, locale, slug, ownsCharacter, editable, mode]);
  const source = useMemo(() => ({ scope, model, data, setField, system, updateData, onBlur }),
    [scope, model, data, setField, system, updateData, onBlur]);
  const latest = useRef<typeof source | null>(null);
  useLayoutEffect(() => {
    latest.current = source;
    return () => { latest.current = null; };
  }, [source]);
  return useMemo(() => ({
    editable: scope.editable,
    tick({ id }: PlaySkillRow, improved: boolean) {
      if (!scope.editable || latest.current?.scope !== scope) return false;
      const { updateData, onBlur, setField, system, model } = latest.current;
      if (updateData) {
        // A merged document can be ahead of the rendered model. Use its raw stored rows so a
        // tick never persists unrelated derived changes; materialize defaults only on first write.
        const written = updateData(current => {
          const live = buildPlayModel(current, { ...system, slug: scope.slug });
          const skill = live.skills.find(row => row.id === id);
          if (!skill?.canImprove || skill.marked === improved) return null;
          const stored = current[paths.skills];
          const rows: typeof live.skillItems = Array.isArray(stored) ? stored : live.skillItems;
          return { [paths.skills]: toPlainJson(rows.map(row => row.id === id ? { ...row, improved } : row)) };
        });
        if (written) onBlur?.();
        return written;
      }
      const skill = model.skills.find(row => row.id === id);
      if (!skill?.canImprove || skill.marked === improved) return false;
      const rows = model.skillItems.map((row) => (row.id === id ? { ...row, improved } : row));
      setField(paths.skills, toPlainJson(rows));
      return true;
    },
    pin({ id }: PlaySkillRow, pinned: boolean) {
      if (!scope.editable || latest.current?.scope !== scope) return;
      const { data, setField } = latest.current;
      const raw = readPath(data, paths.pinnedSkills);
      const stored = Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === "string") : [];
      const next = pinned ? [...stored.filter((row) => row !== id), id] : stored.filter((row) => row !== id);
      setField(paths.pinnedSkills, next);
    },
  }), [scope]);
}

/** Edit mode's 本職 toggle: the row's flag and the card's `occupationalSkills`, points untouched. */
function useOccupationMarkWrite() {
  const { model, editable, update } = useCocPlay();
  const latest = useRef(model);
  useEffect(() => {
    latest.current = model;
  }, [model]);
  return useMemo(() => editable
    ? (id: string, marked: boolean) => update((previous) => {
        const next = setOccupationMarks(latest.current.skillItems, previous.occupationalSkills, [id], marked);
        return { ...previous, [paths.skills]: toPlainJson(next.skills), occupationalSkills: next.occupationalSkills };
      })
    : null, [editable, update]);
}

function OccupationPrefix({ row, name, compact, toggle }: {
  row: PlaySkillRow; name: string; compact: boolean; toggle: ReturnType<typeof useOccupationMarkWrite>;
}) {
  const t = useTranslations("cocPlay.skills");
  const always = row.id === ALWAYS_OCCUPATIONAL;
  const markLabel = always ? t("occupationAlways") : row.occupation ? t("occupationUnmark", { name }) : t("occupationMark", { name });
  return <>
    {row.occupation && (
      <span className="absolute inset-y-2 -left-2 w-1 rounded-full bg-accent" title={t("occupation")} aria-hidden="true" />
    )}
    {toggle && (
      <button type="button" aria-pressed={row.occupation} aria-label={markLabel} title={markLabel} disabled={always}
        onClick={() => toggle(row.id, !row.occupation)}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md hover:bg-muted/50 disabled:opacity-60",
          compact ? "size-11" : "size-8",
          row.occupation ? "text-accent" : "text-muted-foreground/60 hover:text-foreground",
        )}
        data-coc-occupation-toggle={row.id}>
        <Briefcase className={cn("size-4", row.occupation && "fill-accent/25")} aria-hidden="true" />
      </button>
    )}
  </>;
}

function useSkillRollAction<Row extends PlaySkillRow>(row: Row, name: string, onMark?: (row: Row, marked: boolean) => boolean | void) {
  const { values } = useCocPlay();
  const mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return useRollAction(values, `{{#coc[${row.value}]}}`, name, {
    rollKey: row.id,
    improveTarget: () => {
      if (!onMark || !row.canImprove || row.marked) return undefined;
      const tryMark = () => onMark(row, true) !== false;
      return { mark: tryMark, tryMark, unmark: () => onMark(row, false), isMounted: () => mounted.current };
    },
  });
}

function CocSkillRoll({ row, name, onMark, onPin, children }: SkillRollProps<ListRow>) {
  const open = useOpenCocEditor();
  const action = useSkillRollAction(row, name, onMark);
  // Skill values live on rows, not in the top-level field that rollKey normally names.
  const gesture = useFieldRollGesture({ ...action, targetValue: row.value }, name);
  const rollActions = useMemo<CocRollActions | null>(() => onPin ? {
    pin: { pinned: row.pinned, toggle: () => onPin(row, !row.pinned) },
    edit: () => open({ kind: "skill", id: row.id }, { fromPlay: true }),
    prepareEdit: preloadEditors,
  } : null, [onPin, row, open]);
  return children({ ...gesture, canRoll: action.canRoll, dialog: <>
    <CocRollActionsContext.Provider value={rollActions}>{gesture.dialog}</CocRollActionsContext.Provider>
    {action.dialog}
  </> });
}

function useSkillPlaceholder(editing: boolean) {
  const t = useTranslations("cocPlay.skills");
  return (row: PlaySkillRow, name: string) => row.unnamedSlot
    ? t(editing ? "unnamedSlot" : "missingSpecialty", { name }) : undefined;
}

function SkillShortcut({ row, name, label, tick, acceptsFallbackKey }: {
  row: PlaySkillRow; name: string; label: string; tick: ReturnType<typeof useSkillWrites>["tick"];
  acceptsFallbackKey: (key: string) => boolean;
}) {
  const action = useSkillRollAction(row, name, tick);
  const offered = action.canRoll && !action.tapOpensForm;
  const gesture = useFieldRollGesture({ ...action, targetValue: row.value }, name);
  useRollShortcuts(offered ? [{
    key: row.id, label, value: row.value, acceptsFallbackKey,
    roll: () => void action.trigger(0), adjust: gesture.openOptions,
  }] : null);
  return offered ? <>{gesture.dialog}{action.dialog}</> : null;
}

/** Use the play model once, independent of the active tab, search and duplicate pinned rows. */
export function SkillRollShortcuts() {
  const characterId = useRollShortcutCharacterId();
  const { editable, tick } = useSkillWrites(characterId);
  const locale = messagesLocale(useLocale());
  const { ownsCharacter, model, system } = useCocPlay();
  const master = system.gameData.skills as SkillsMaster | undefined;
  const acceptsFallbackKey = skillNameFallback(master);
  const placeholder = useSkillPlaceholder(false);
  const t = useTranslations("cocPlay.skills");
  if (!characterId || !ownsCharacter || !editable) return null;

  // The shortcut store merges by label before matching history by key. Number only collisions,
  // including unnamed trained specialties. The roll itself still carries the sheet's exact name.
  const reserved = new Set<string>();
  const duplicates = new Map<string, number>();
  const names = model.skills.map(row => {
    const name = placeholder(row, row.names[locale]) ?? row.names[locale];
    if (reserved.has(name)) duplicates.set(name, 1);
    reserved.add(name);
    return name;
  });
  return model.skills.map((row, index) => {
    const name = names[index];
    let label = name;
    let number = duplicates.get(name);
    if (number !== undefined) {
      // A custom row can already have a numbered name. Never loop on a broken translation.
      const limit = number + reserved.size;
      do { label = t("numberedShortcut", { name, number: number++ }); } while (reserved.has(label) && number <= limit);
      if (reserved.has(label)) return null;
      duplicates.set(name, number);
      reserved.add(label);
    }
    return <SkillShortcut key={`${characterId}:${locale}:${row.id}`} row={row} name={name} label={label}
      tick={tick} acceptsFallbackKey={acceptsFallbackKey} />;
  });
}

/** On phones improvement and development stay beside the search, clear of the roll dock. */
function ImprovementEntry() {
  const t = useTranslations("cocPlay.actions");
  const { editable, model, slug } = useCocPlay();
  const sheets = useCocSheets();
  const marked = model.skills.filter((row) => row.marked).length;
  if (!editable || slug !== COC7E_CLASSIC_SLUG || marked === 0) return null;
  return (
    <button
      type="button"
      className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-accent/70 px-4 text-sm font-medium hover:bg-muted"
      onPointerDown={() => sheets.preload("improvement")}
      onFocus={() => sheets.preload("improvement")}
      onClick={() => sheets.open("improvement")}
      aria-haspopup="dialog"
      data-coc-improvement-open
    >
      {t("improvement", { count: marked })}
    </button>
  );
}

export function SkillsTab({ compact, writes }: { compact: boolean; writes: ReturnType<typeof useSkillWrites> }) {
  const t = useTranslations("cocPlay.skills");
  const { model, slug } = useCocPlay();
  const editing = useCocInteraction().mode === "edit";
  const open = useOpenCocEditor();
  const placeholder = useSkillPlaceholder(editing);
  const markOccupation = useOccupationMarkWrite();
  const [templateOpen, setTemplateOpen] = useState(false);
  // A System without an occupation library has no template to compare with.
  const toggleTemplate = getCoc7eFamilyData(slug).occupations.length > 0 ? () => setTemplateOpen((open) => !open) : undefined;
  const source = editing ? model.editSkills : model.skills;
  const rows = useMemo(() => source.map(row => ({ ...row, canMark: row.canImprove })), [source]);
  return <SkillList<ListRow, PlaySkillFilter>
    marker="coc" compact={compact} rows={rows} filters={PLAY_SKILL_FILTERS} filterLabel={id => t(`filter.${id}`)}
    Roll={CocSkillRoll} onMark={writes.editable ? writes.tick : undefined} onPin={writes.editable ? writes.pin : undefined}
    onEdit={editing ? row => open({ kind: "skill", id: row.id }) : undefined}
    searchPlaceholder={t("search")} searchActions={compact && !editing && <><ImprovementEntry /><DevelopmentEntry className="h-11 shrink-0" /></>}
    markLabel={name => t("mark", { name })} editHint={editing ? t("editHint") : undefined}
    placeholderName={placeholder}
    dataAttributes={row => ({ "data-occupation": row.occupation || undefined })}
    prefix={(row, name) => <OccupationPrefix row={row} name={name} compact={compact} toggle={editing ? markOccupation : null} />}
    detail={row => {
      const half = Math.floor(row.value / 2);
      const fifth = Math.floor(row.value / 5);
      return <span className="shrink-0 text-sm text-muted-foreground tabular-nums" title={t("fractions", { half, fifth })}>
        {half} | {fifth}
      </span>;
    }}
  >
    {list => <>
      {editing && (
        <PlayLoadBoundary marker="coc" fallback={<Skeleton className="h-16 rounded-xl bg-muted/40" aria-hidden="true" />}>
          <EditPanels.SkillsHeader templateOpen={templateOpen} onToggleTemplate={toggleTemplate} />
        </PlayLoadBoundary>
      )}
      {editing && templateOpen ? (
        <div className="flex flex-col gap-3 @[40rem]/skills:grid @[40rem]/skills:grid-cols-[minmax(20rem,1fr)_clamp(19rem,44%,26rem)] @[40rem]/skills:items-start @[40rem]/skills:gap-4">
          <PlayLoadBoundary marker="coc" fallback={<Skeleton className="h-40 rounded-xl bg-muted/40 @[40rem]/skills:order-2" aria-hidden="true" />}>
            <EditPanels.OccupationTemplate className="@[40rem]/skills:order-2" onClose={() => setTemplateOpen(false)} />
          </PlayLoadBoundary>
          <div className="@container min-w-0 space-y-3">{list}</div>
        </div>
      ) : list}
    </>}
  </SkillList>;
}
