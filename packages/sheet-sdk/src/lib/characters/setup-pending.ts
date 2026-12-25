/**
 * `ui.setupPending`: a Character still being built. A blank card made by 建立新角色卡 (or the
 * wizard's skip) carries it, so the sheet opens in edit even when its System has a play view.
 * 完成建立 or the first switch to 遊玩 removes it. Wizard-made and imported cards never carry it.
 */
export const SETUP_PENDING_PATH = "ui.setupPending";

function uiOf(data: Record<string, unknown>): Record<string, unknown> | undefined {
  const ui = data.ui;
  return ui !== null && typeof ui === "object" && !Array.isArray(ui) ? (ui as Record<string, unknown>) : undefined;
}

export function isSetupPending(data: Record<string, unknown>): boolean {
  return uiOf(data)?.setupPending === true;
}

/** `data` with the flag set, keeping the rest of `ui`. */
export function withSetupPending<T extends Record<string, unknown>>(data: T): T {
  return { ...data, ui: { ...uiOf(data), setupPending: true } };
}

/** `data` without the flag (the key removed, not set false), keeping the rest of `ui`. */
export function withoutSetupPending<T extends Record<string, unknown>>(data: T): T {
  const ui = uiOf(data);
  if (!ui || !Object.hasOwn(ui, "setupPending")) return data;
  const { setupPending: _cleared, ...rest } = ui;
  return { ...data, ui: rest };
}
