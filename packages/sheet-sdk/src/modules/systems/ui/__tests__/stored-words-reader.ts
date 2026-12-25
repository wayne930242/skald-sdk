import type { ReactNode } from "react";
import { createElement } from "react";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { LoadedSystem } from "@skald/types/system";
import { compileSchemaI18n } from "@skald/sheet-sdk/lib/i18n/schema-i18n";
import type { SheetAdapter } from "../system-plugin-ui";

type Data = Record<string, unknown>;
type Path = (string | { id: string })[];
export type WordsLocale = "en" | "zh-TW";

const step = (value: unknown, part: string | { id: string }) => typeof part === "string"
  ? (value as Data | undefined)?.[part]
  : (value as Data[] | undefined)?.find(({ id }) => id === part.id);

/**
 * What a System's sheet calls the values it stores: asked through its real adapter, as the choice
 * between two versions of a field does. `messages` are the ones the sheet's page provides.
 */
export async function sheetWords(adapter: SheetAdapter, system: Partial<LoadedSystem>, locale: WordsLocale, messages: Data, data: Data) {
  // eslint-disable-next-line react/no-children-prop -- a .ts test without JSX; the typed createElement overloads reject children as an argument here
  const wrapper = ({ children }: { children: ReactNode }) => createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: "UTC", children });
  const { result } = renderHook(() => adapter.useAdapter({ system: system as LoadedSystem, initialData: data } as Parameters<SheetAdapter["useAdapter"]>[0]), { wrapper });
  const compiled = compileSchemaI18n(messages);
  const words = await result.current.loadStoredWords!({ locale, message: (key) => compiled.messages[key], values: [data] });
  const at = (path: Path) => path.reduce(step, data as unknown);
  return {
    /** The names of the value at `path`, outermost first; the schema's label names the field itself. */
    name: (...path: Path) => path
      .map((_, index) => path.slice(0, index + 1))
      .map((part) => words.name({ path: part, value: at(part), data })
        ?? (part.length === 1 ? compiled.resolveI18n(system.schema?.fields[String(part[0])]?.label) : "(stored key)"))
      .filter(Boolean).join(" · "),
    text: (path: Path, value: unknown) => words.text?.({ path, value, data }),
  };
}
