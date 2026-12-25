"use client";

import { createContext, useEffect, useSyncExternalStore, type ComponentType, type FocusEvent, type ReactNode } from "react";
import type { LoadedSystem } from "@skald/types/system";
import type { RollPanelEntry } from "@skald/sheet-sdk/modules/rolls/domain/roll-panel";

/**
 * Where a sheet shows the roll desk's result (W1c): `rail` is a column of the sheet (the CoC play
 * view's left column on a wide screen), `bar` a strip at the bottom of the sheet that expands into
 * a panel (a phone).
 */
export type RollDockPlacement = "rail" | "bar";

/** The phone drawer reserves this row outside its scrollable character fields. */
export const SessionRollFooter = createContext<HTMLElement | null>(null);

/** The desk's pointer and focus handlers: a result the user is on does not close on its own. */
export interface RollDockHoldHandlers {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: (event: FocusEvent<HTMLElement>) => void;
}

/**
 * What the desk hands a dock: its state and the parts it already wired. The dock only lays them
 * out; it never changes the result card, the post-roll actions or the follow-ups.
 */
export interface RollDockProps {
  system: LoadedSystem;
  placement: RollDockPlacement;
  /** The desk's host: the sheet page or a table's character panel (a floating card never docks). */
  surface: "page" | "session";
  /** The newest result; absent before the first roll. */
  latest: RollPanelEntry | undefined;
  /** A result is showing: a new one opens it, the close button and the auto-close close it. */
  open: boolean;
  /** The user opened the desk (a bar's full panel, or a desk reopened after it was closed). */
  expanded: boolean;
  /** The latest result still has something to do (push, Luck, a follow-up, an improvement tick). */
  hasActions: boolean;
  /** The latest result's card with its post-roll actions and follow-ups; null with no result. */
  card: ReactNode;
  /** The table's audience picker; null where the System picks it per roll or out of a table. */
  controls: ReactNode;
  /** The earlier results (`[data-roll-history]`); null when there are none. */
  history: ReactNode;
  onExpand: () => void;
  onCollapse: () => void;
  onClose: () => void;
  hold: RollDockHoldHandlers;
}

/** A sheet's place for the desk's result: an element of the sheet's own DOM and its layout. */
export interface RollDockHost {
  element: HTMLElement;
  placement: RollDockPlacement;
  Dock: ComponentType<RollDockProps>;
}

let hosts: readonly RollDockHost[] = [];
const listeners = new Set<() => void>();
const NONE: readonly RollDockHost[] = [];

function setHosts(next: readonly RollDockHost[]) {
  hosts = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Registers `host` while the calling component is mounted (null registers nothing). Hosts are
 * keyed by element: a host that unmounts leaves, so the next sheet without one gets the desk's
 * own floating card again.
 */
export function useRollDockHost(host: RollDockHost | null): void {
  const element = host?.element;
  const placement = host?.placement;
  const Dock = host?.Dock;
  useEffect(() => {
    if (!element || !placement || !Dock) return;
    const entry: RollDockHost = { element, placement, Dock };
    setHosts([...hosts.filter((item) => item.element !== element), entry]);
    return () => setHosts(hosts.filter((item) => item !== entry));
  }, [element, placement, Dock]);
}

/** Every registered host, newest last. */
export function useRollDockHosts(): readonly RollDockHost[] {
  return useSyncExternalStore(subscribe, () => hosts, () => NONE);
}

/**
 * The host a desk docks in: the newest one inside `scope`, the desk's own part of the page (its
 * sheet), so a desk never draws into another sheet's host.
 */
export function findRollDockHost(list: readonly RollDockHost[], scope: Element | null): RollDockHost | undefined {
  if (!scope) return undefined;
  for (let index = list.length - 1; index >= 0; index--) {
    const host = list[index];
    if (host.element.isConnected && scope.contains(host.element)) return host;
  }
  return undefined;
}
