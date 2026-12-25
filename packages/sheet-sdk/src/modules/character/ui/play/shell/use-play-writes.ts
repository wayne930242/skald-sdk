"use client";

import { useCallback } from "react";

type Data = Record<string, unknown>;

export interface PlayWriteSource {
  editable: boolean;
  onChange?: (path: string, value: unknown) => void;
  onBlur?: () => void;
  setData?: (updater: (previous: Data) => Data) => void;
}

export interface PlayWrites {
  /** The sheet takes writes: editable, with a write path. */
  canWrite: boolean;
  /** Writes one field and saves; nothing when the sheet takes no writes. */
  setField: (path: string, value: unknown) => void;
  /** Updates the whole character data and saves; nothing when the sheet takes no writes. */
  update: (updater: (previous: Data) => Data) => void;
}

/** A play view's writes, from the renderer's schema context, gated on `editable`. */
export function usePlayWrites({ editable, onChange, onBlur, setData }: PlayWriteSource): PlayWrites {
  const canWrite = editable && !!onChange;
  const setField = useCallback(
    (path: string, value: unknown) => {
      if (!canWrite) return;
      onChange?.(path, value);
      onBlur?.();
    },
    [canWrite, onChange, onBlur],
  );
  const update = useCallback(
    (updater: (previous: Data) => Data) => {
      if (!canWrite || !setData) return;
      setData(updater);
      onBlur?.();
    },
    [canWrite, setData, onBlur],
  );
  return { canWrite, setField, update };
}
