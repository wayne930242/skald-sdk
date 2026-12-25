// 系統專屬的角色卡行為（TS handlers、選項來源、需要狀態的 modal）掛在宿主上的唯一接口。
// 一個 adapter 是一個 hook：宿主每次渲染都呼叫它，拿回 handlers、選項來源、
// 初始資料與要渲染在角色卡旁邊的 dialogs。系統 ID 在頁面存活期間不會變，
// 所以每個宿主實例呼叫的永遠是同一個 adapter 的 hook。
//
// generic 是空 adapter：沒有 handlers、沒有 modal，初始資料就是傳進來的資料。
import type { EditorHandlers } from "@skald/sheet-sdk/modules/sheet-schema";
import type {
  LazySystemPluginUi,
  SheetAdapter,
  SheetAdapterInput,
  SheetAdapterOutput,
} from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";

export type { SheetAdapter, SheetAdapterInput, SheetAdapterOutput } from "@skald/sheet-sdk/modules/systems/ui/system-plugin-ui";

const NO_HANDLERS: EditorHandlers = {};

function useGenericSheetAdapter({
  system,
  initialData,
}: SheetAdapterInput): SheetAdapterOutput {
  return {
    handlers: NO_HANDLERS,
    defaultData: initialData || system.defaultData,
    dialogs: null,
  };
}

const GENERIC_ADAPTER: SheetAdapter = { useAdapter: useGenericSheetAdapter };

/** The adapter key of a generic sheet's own System adapter: `system:<slug>`. */
export function genericSheetAdapterKey(systemId: string): string {
  return `system:${systemId}`;
}

/**
 * 依系統設定的 `sheetComponent` 選 adapter；沒設定或未知時走 generic。
 * A generic sheet (`sheetComponent` unset or `generic`) may still have its System's own adapter,
 * registered as `system:<slug>` and found when `systemId` is given (its plugin loads by slug in
 * `SystemPluginGate`); others keep the generic one.
 * Pass the lazy catalog to diagnose a host that forgot its SystemPluginGate; omit it for a generic fallback.
 */
export function getSheetAdapter(
  sheetComponent: string | undefined,
  pluginAdapters?: ReadonlyMap<string, SheetAdapter>,
  lazyRuntimeUi?: readonly LazySystemPluginUi<unknown>[],
  systemId?: string,
): SheetAdapter {
  if (!sheetComponent || sheetComponent === "generic") {
    return (systemId && pluginAdapters?.get(genericSheetAdapterKey(systemId))) || GENERIC_ADAPTER;
  }
  const adapter = pluginAdapters?.get(sheetComponent);
  if (adapter) return adapter;
  if (lazyRuntimeUi?.some((entry) => entry.sheetComponents?.includes(sheetComponent))) {
    throw new Error(
      `Sheet adapter "${sheetComponent}" loads on demand but is not loaded: mount SystemPluginGate around this character sheet host.`,
    );
  }
  return GENERIC_ADAPTER;
}
