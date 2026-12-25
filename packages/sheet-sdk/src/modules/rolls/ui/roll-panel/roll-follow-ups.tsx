"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import type { DiceVisibility } from "@skald/dice";
import type { LoadedSystem } from "@skald/types/system";
import { entryDelivery, type RollDeliveryState, type RollPanelEntry } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";
import type { RollFollowUpOutcome, RollFollowUpRequest } from "@skald/sheet-sdk/modules/rolls/domain/roll-context-types";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { useRollInteractionMode } from "@skald/sheet-sdk/modules/rolls/ui/context/interaction-mode";
import { useRollPanelStore, type FollowUpState } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import type { RollPanelSheet } from "./post-roll-actions";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

export type { FixedDie, RollDelivered, RollDelivery, RollFollowUpRequest, RollFollowUpRolled } from "@skald/sheet-sdk/modules/rolls/domain/roll-context-types";

/** The roll a follow-up hangs under, as the roll desk holds it. Read-only: a follow-up never changes it. */
export interface RollFollowUpResult {
  /** The desk entry's id; a follow-up's own rolls and chat lines name it. */
  readonly id: string;
  /** For a push, the entry it re-rolled. */
  readonly followsId?: string;
  readonly label: string;
  /** What was rolled (a field id, a skill id, `weapon:<row id>`). */
  readonly rollKey?: string;
  /** The dice rule that judged it (`coc7`). */
  readonly ruleId?: string;
  /** The final faces: the kept tens and units of a percentile check, else every die as rolled. */
  readonly faces: readonly number[];
  readonly total: number;
  /** The plain roll's dice, e.g. `1D6`; absent on checks. */
  readonly notation?: string;
  /** The target or opposition the roll was judged against. */
  readonly target?: number;
  readonly difficulty?: "hard" | "extreme";
  /** The outcome: the success level id (`failure`, `extreme`, a PbtA tier…). */
  readonly outcome?: string;
  readonly sentToChat: boolean;
  /**
   * What happened to its chat message, first send or resend (`rollFollowUpResult` always sets it);
   * `duplicate` is never `sentToChat`.
   */
  readonly delivery?: RollDeliveryState;
  /** The chat row, when a caller's own delivery posted the roll (a table rules port's root roll). */
  readonly messageId?: string;
  /** Who sees the roll; a follow-up's rolls and chat lines go to the same audience. */
  readonly audience: DiceVisibility;
  readonly pushed?: boolean;
}

/**
 * The sheet the roll came from: a live read of its data and the sheet's own write path
 * (`runtime.setField` → Yjs, then `save`). Absent where the desk has no sheet (a floating card).
 */
export interface RollFollowUpCharacter extends RollPanelSheet {
  readonly id: string | null;
}

/**
 * Optional host capabilities, by name: an open bag a host fills where it can (a table session adds
 * `table.rolls`, the table rules roll port); a standalone sheet passes none. Check for a key before using it.
 */
export type RollFollowUpCapabilities = Readonly<Record<string, unknown>>;

/** A follow-up's own state for one result, as plain data the desk keeps (see `RollFollowUpProps.state`). */
export type RollFollowUpState = FollowUpState;

export interface RollFollowUpProps {
  readonly result: RollFollowUpResult;
  readonly character: RollFollowUpCharacter | null;
  readonly capabilities: RollFollowUpCapabilities;
  readonly system: LoadedSystem;
  /**
   * Posts a follow-up as a NEW roll through the desk's execute path, to chat with `result`'s
   * audience and the given label. `fixedDice` makes it result-only: the dice show the given faces
   * (Fate's +2 on the kept faces). Null when the roll did not happen.
   */
  readonly roll: (request: RollFollowUpRequest) => Promise<RollFollowUpOutcome | null>;
  /**
   * A chat line recording an applied change (「SAN 70 → 65」), in a table and only when `result` went
   * to chat; false otherwise.
   */
  readonly note: (note: { label: string; value: number }) => Promise<boolean>;
  /**
   * This result's follow-up state, kept by the desk per result id rather than in the component: it
   * survives closing and reopening the card and a host change, so a change already applied is shown
   * as applied (with its undo) and never offered again. Empty for a new result; dropped when the
   * result leaves the desk's history.
   */
  readonly state: RollFollowUpState;
  /**
   * Updates `state` from its latest value, synchronously (an updater can claim a flag and know it
   * won). Works after the component unmounted, so an apply still in flight is not lost.
   */
  readonly updateState: (update: (state: RollFollowUpState) => RollFollowUpState) => void;
}

/** A plugin's follow-ups: which results get one, and what it draws under them. */
export interface RollFollowUps {
  readonly selectableHistory?: boolean;
  /** A history pick moves focus to the newly displayed card for further action. */
  readonly focusHistorySelection?: true;
  /** Pure and cheap: the desk asks it for every result it shows. */
  matches(result: RollFollowUpResult, character: RollFollowUpCharacter | null, system: LoadedSystem): boolean;
  readonly Component: ComponentType<RollFollowUpProps>;
}

/**
 * The registration for a follow-up key, loaded on demand; null when it has none. The key is the
 * System's sheet component, or `system:<slug>` for a generic sheet (`rollFollowUpKey`).
 */
export type LoadRollFollowUps = (key: string) => Promise<RollFollowUps> | null;

/**
 * Which follow-ups a System's results get: its sheet component's, or for a generic sheet (no sheet
 * component of its own) its slug's, as `system:<slug>`.
 */
export function rollFollowUpKey(config: Pick<LoadedSystem["config"], "id" | "sheetComponent"> | undefined): string | undefined {
  if (!config) return undefined;
  const component = config.sheetComponent;
  return component && component !== "generic" ? component : config.id ? `system:${config.id}` : undefined;
}

interface RollFollowUpsContextValue {
  readonly load: LoadRollFollowUps | null;
  readonly capabilities: RollFollowUpCapabilities;
}

const NO_CAPABILITIES: RollFollowUpCapabilities = Object.freeze({});
const RollFollowUpsContext = createContext<RollFollowUpsContextValue>({ load: null, capabilities: NO_CAPABILITIES });

/** The app's follow-up registry (`plugins/registry.roll-follow-ups.ui.ts`), for every roll desk below. */
export function RollFollowUpsProvider({ load, children }: { load: LoadRollFollowUps; children: ReactNode }) {
  const parent = useContext(RollFollowUpsContext);
  const value = useMemo(() => ({ load, capabilities: parent.capabilities }), [load, parent.capabilities]);
  return <RollFollowUpsContext.Provider value={value}>{children}</RollFollowUpsContext.Provider>;
}

/** Adds host capabilities (a table's) to the follow-ups below; inner keys win. */
export function RollFollowUpCapabilitiesProvider({
  capabilities,
  children,
}: {
  capabilities: RollFollowUpCapabilities;
  children: ReactNode;
}) {
  const parent = useContext(RollFollowUpsContext);
  const value = useMemo(
    () => ({ load: parent.load, capabilities: { ...parent.capabilities, ...capabilities } }),
    [parent, capabilities],
  );
  return <RollFollowUpsContext.Provider value={value}>{children}</RollFollowUpsContext.Provider>;
}

const loadedFollowUps = new WeakMap<LoadRollFollowUps, Map<string, RollFollowUps | null>>();
const pendingFollowUps = new WeakMap<LoadRollFollowUps, Map<string, Promise<void>>>();

function cachedFollowUps(load: LoadRollFollowUps, sheetComponent: string): RollFollowUps | null | undefined {
  return loadedFollowUps.get(load)?.get(sheetComponent);
}

/** Starts loading a component's follow-ups; null when it registers none (then nothing loads, ever). */
function startLoad(load: LoadRollFollowUps, sheetComponent: string): Promise<void> | null {
  let pending = pendingFollowUps.get(load);
  if (!pending) pendingFollowUps.set(load, (pending = new Map()));
  const started = pending.get(sheetComponent);
  if (started) return started;
  let loaded = loadedFollowUps.get(load);
  if (!loaded) loadedFollowUps.set(load, (loaded = new Map()));
  const store = loaded;
  const registered = load(sheetComponent);
  if (!registered) {
    store.set(sheetComponent, null);
    return null;
  }
  const promise = registered.then(
    (followUps) => {
      store.set(sheetComponent, followUps);
    },
    () => {
      // A failed chunk is retried by the next result, not kept
      pending.delete(sheetComponent);
    },
  );
  pending.set(sheetComponent, promise);
  return promise;
}

/**
 * The follow-ups registered for the sheet component, loaded the first time a desk of that
 * component shows a result; null until loaded and for components that register none. A System
 * without a registration never loads anything.
 */
export function useRollFollowUps(config: LoadedSystem["config"] | undefined, enabled = true): RollFollowUps | null {
  // Generic sheets share a renderer, not a ruleset. Keep their result loaders and caches separate.
  const sheetComponent = rollFollowUpKey(config);
  const { load } = useContext(RollFollowUpsContext);
  const cached = load && sheetComponent ? cachedFollowUps(load, sheetComponent) : null;
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (!enabled || !load || !sheetComponent || cached !== undefined) return;
    let live = true;
    void startLoad(load, sheetComponent)?.then(() => {
      if (live) setLoaded((count) => count + 1);
    });
    return () => {
      live = false;
    };
  }, [enabled, load, sheetComponent, cached]);
  return cached ?? null;
}

/** The read-only view of a desk entry a follow-up gets. */
export function rollFollowUpResult(entry: RollPanelEntry): RollFollowUpResult {
  const percentile = !!entry.tensDice?.length;
  return {
    id: entry.id,
    ...(entry.followsId !== undefined && { followsId: entry.followsId }),
    label: entry.label,
    ...(entry.rollKey !== undefined && { rollKey: entry.rollKey }),
    ...(entry.ruleId !== undefined && { ruleId: entry.ruleId }),
    faces: percentile ? [entry.selectedTens ?? 0, entry.selectedUnits ?? 0] : [...entry.rolls],
    total: entry.total,
    ...(entry.notation !== undefined && { notation: entry.notation }),
    ...(entry.targetValue !== undefined && { target: entry.targetValue }),
    ...(entry.difficulty !== undefined && { difficulty: entry.difficulty }),
    ...(entry.successLevel !== undefined && { outcome: entry.successLevel }),
    sentToChat: entry.sentToChat,
    delivery: entryDelivery(entry),
    ...(entry.messageId !== undefined && { messageId: entry.messageId }),
    audience: entry.visibility,
    ...(entry.pushed && { pushed: true }),
  };
}

const NO_STATE: RollFollowUpState = Object.freeze({});

/** The desk's follow-up state for one result id (`RollFollowUpProps.state` and `updateState`). */
export function useRollFollowUpState(entryId: string) {
  const state = useRollPanelStore((store) => store.followUps[entryId]) ?? NO_STATE;
  const updateState = useCallback(
    (update: (state: RollFollowUpState) => RollFollowUpState) =>
      useRollPanelStore.getState().updateFollowUp(entryId, update),
    [entryId],
  );
  return { state, updateState };
}

interface RollFollowUpSlotProps {
  entry: RollPanelEntry;
  system: LoadedSystem;
  followUps: RollFollowUps | null;
  sheet?: RollPanelSheet;
  hostCharacterId?: string | null;
}

/**
 * The plugin's follow-up under a desk result (SAN loss, damage, Fate's +2), when the plugin
 * registered one for the System's sheet component and it matches the result; nothing otherwise.
 * Keyed by the entry: a new result starts a new follow-up, and its state lives in the desk's store
 * by entry id, so closing and reopening the card shows the same follow-up as it was.
 */
export function RollFollowUpSlot({ entry, system, followUps, sheet, hostCharacterId }: RollFollowUpSlotProps) {
  // Edit mode opens editors, so a roll's follow-ups (SAN loss, damage) never render there
  const editing = useRollInteractionMode() === "edit";
  const roll = useRollOptional();
  const { capabilities } = useContext(RollFollowUpsContext);
  // The desk's live delivery: a resend changes the entry in the desk, not the entry passed here
  const live = useRollPanelStore((store) => store.results.find((item) => item.id === entry.id));
  const sentToChat = live?.sentToChat ?? entry.sentToChat;
  const delivery = entryDelivery(live ?? entry);
  const result = useMemo(() => rollFollowUpResult({ ...entry, sentToChat, delivery }), [entry, sentToChat, delivery]);
  const { state, updateState } = useRollFollowUpState(entry.id);
  const character = useMemo<RollFollowUpCharacter | null>(
    () => (sheet ? { ...sheet, id: hostCharacterId ?? entry.characterId ?? null } : null),
    [sheet, hostCharacterId, entry.characterId],
  );
  if (editing || !roll || !followUps || !followUps.matches(result, character, system)) return null;
  const { Component } = followUps;
  return (
    <div data-roll-follow-up>
      {/* A card whose labels failed to load keeps its retry here, not the desk's or the page's. */}
      <PlayLoadBoundary key={entry.id} marker="follow-up">
        <Component
          result={result}
          character={character}
          capabilities={capabilities}
          system={system}
          roll={(request) => roll.rollFollowUp(entry.id, request)}
          note={(note) => roll.postFollowUpNote(entry.id, note)}
          state={state}
          updateState={updateState}
        />
      </PlayLoadBoundary>
    </div>
  );
}
