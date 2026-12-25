"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";
import { retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/** The editor dialog a play view's edit chunk exports: one request at a time. */
export interface PlayEditorDialogProps<Request> {
  request: Request;
  onClose: () => void;
  /** Opens a follow-up editor (a row after its library pick), keeping where the first one came from. */
  onOpen: (request: Request) => void;
}

/**
 * Opens an editor. In play mode only a request marked `fromPlay` opens (a roll dialog's ✎); a
 * play-mode tap never edits.
 */
export type OpenPlayEditor<Request> = (request: Request, options?: { fromPlay?: boolean }) => void;

export interface PlayEditorHost<Request, Module> {
  /** Holds the open editor; edit mode loads the editor chunk ahead, so the first tap opens at once. */
  EditorHost: ComponentType<{ editing: boolean; children: ReactNode }>;
  /** Opens an editor; outside the host (a test without one) it does nothing. */
  useOpenEditor: () => OpenPlayEditor<Request>;
  /** Loads the edit chunk ahead. */
  preload: () => Promise<unknown>;
  /** A component of the same edit chunk (a tab's edit panel), loaded with it. */
  lazyPart: <P extends object>(pick: (module: Module) => ComponentType<P>) => ComponentType<P>;
}

/**
 * A play view's editors as their own chunk: `load` imports it (when edit mode starts, never with a
 * play load) and `dialog` picks its editor dialog. A failed load is dropped, so the next try
 * imports again.
 */
export function createPlayEditorHost<Request, Module>(
  load: () => Promise<Module>,
  dialog: (module: Module) => ComponentType<PlayEditorDialogProps<Request>>,
): PlayEditorHost<Request, Module> {
  let chunk: Promise<Module> | undefined;
  const loadChunk = () => chunk ??= load().catch((error: unknown) => {
    chunk = undefined;
    throw error;
  });
  const preload = (): Promise<unknown> => loadChunk();
  const lazyPart = <P extends object>(pick: (module: Module) => ComponentType<P>): ComponentType<P> =>
    retryableLazy(() => loadChunk().then((module) => ({ default: pick(module) })));
  const EditorDialog = lazyPart(dialog);
  const OpenEditor = createContext<OpenPlayEditor<Request>>(() => {});

  function EditorHost({ editing, children }: { editing: boolean; children: ReactNode }) {
    const [state, setState] = useState<{ request: Request; fromPlay: boolean } | null>(null);
    useEffect(() => {
      if (editing) void preload().catch(() => {});
    }, [editing]);
    const open = useCallback<OpenPlayEditor<Request>>((next, options) => setState({ request: next, fromPlay: options?.fromPlay === true }), []);
    const close = useCallback(() => setState(null), []);
    const reopen = useCallback((next: Request) => setState((previous) => ({ request: next, fromPlay: previous?.fromPlay === true })), []);
    return (
      <OpenEditor.Provider value={open}>
        {children}
        {state && (editing || state.fromPlay) && (
          <PlayLoadBoundary marker="editor" onClose={close}>
            <EditorDialog request={state.request} onClose={close} onOpen={reopen} />
          </PlayLoadBoundary>
        )}
      </OpenEditor.Provider>
    );
  }

  return {
    EditorHost,
    useOpenEditor: () => useContext(OpenEditor),
    preload,
    lazyPart,
  };
}
