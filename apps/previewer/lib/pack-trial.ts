import { useCallback, useEffect, useRef, useState } from "react";
import { issuePointer, parseSystemPack, SYSTEM_PACK_LIMITS } from "@skald/sheet-sdk/modules/systems/domain/system-pack";
import { findAuthorWarnings } from "@skald/sheet-sdk/modules/templates/sheet-artifact";
import { followFolder, type FolderLink } from "./follow-folder";
import type { BuiltPack } from "./pack-folders";
import { preparePack } from "./system-pack";

type CharacterData = Record<string, unknown>;
export type Prepared = ReturnType<typeof preparePack>;
export type PackSelection = { kind: "file"; file: File } | { kind: "folder"; dir: string };

interface PackTrial {
  /** The last pack that opened, and the character on its sheet. */
  shown?: { preview: Prepared; data: CharacterData };
  /** Whether the newest version opened, or `shown` is older. */
  ok: boolean;
  problems: string[];
  /** A folder only. */
  live?: { checkedAt: Date; link: FolderLink };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The character after the author saved the pack: what they filled in stays, and untouched fields take the new starting values. */
export function carryCharacter(data: CharacterData, before: CharacterData, after: CharacterData): CharacterData {
  const keys = new Set([...Object.keys(data), ...Object.keys(after)]);
  return Object.fromEntries([...keys].map((key) => [key, same(data[key], before[key]) ? after[key] : data[key]])
    .filter(([, value]) => value !== undefined));
}

async function openPack(text: string, icons: ReadonlySet<string>): Promise<{ preview: Prepared; warnings: string[] } | { problems: string[] }> {
  try {
    const { pack, issues } = await parseSystemPack(text, { gameIconNames: icons });
    if (pack) {
      const warnings = findAuthorWarnings(pack.system as unknown as Parameters<typeof findAuthorWarnings>[0]);
      return { preview: preparePack(pack), warnings: warnings.map(({ code, path, message }) => `warning: ${code} ${issuePointer(path)}: ${message}`) };
    }
    return { problems: issues.map(({ code, path, message }) => `${code} ${issuePointer(path)}: ${message}`) };
  } catch (error) {
    return { problems: [error instanceof Error ? error.message : String(error)] };
  }
}

/** The caller keys the trial by selection. */
export function usePackTrial(selection: PackSelection, iconNames: readonly string[]) {
  const [trial, setTrial] = useState<PackTrial>();
  const character = useRef<CharacterData>({});
  const starting = useRef<CharacterData>(undefined);
  const keep = useCallback((data: CharacterData) => { character.current = data; }, []);
  useEffect(() => {
    let disposed = false;
    const icons = new Set(iconNames);
    const publish = async (text: string | undefined, said: string[], live?: PackTrial["live"]) => {
      const opened = text === undefined ? { problems: [] } : await openPack(text, icons);
      if (disposed) return;
      if ("problems" in opened) {
        // The author is in the middle of a change: the last sheet stays, with its character.
        setTrial((last) => ({ shown: last?.shown, ok: false, problems: [...said, ...opened.problems], live }));
        return;
      }
      const { preview, warnings } = opened;
      const after = preview.system.defaultData as CharacterData;
      const data = starting.current ? carryCharacter(character.current, starting.current, after) : after;
      starting.current = after;
      character.current = data;
      setTrial({ shown: { preview, data }, ok: true, problems: live ? said : warnings, live });
    };
    if (selection.kind === "file") {
      const { file } = selection;
      if (file.size > SYSTEM_PACK_LIMITS.maxPackBytes) {
        void publish(undefined, [`limit_exceeded: ${file.size} > ${SYSTEM_PACK_LIMITS.maxPackBytes} (maxPackBytes)`]);
      } else {
        void file.text().then((text) => publish(text, []), (error: unknown) => publish(undefined, [String(error)]));
      }
      return () => { disposed = true; };
    }
    const stop = followFolder<BuiltPack>("/api/pack-folder", selection.dir,
      ({ text, problems }) => publish(text, problems, { checkedAt: new Date(), link: "watching" }),
      (link) => setTrial((last) => last?.live && last.live.link !== link ? { ...last, live: { ...last.live, link } } : last));
    return () => {
      disposed = true;
      stop();
    };
  }, [iconNames, selection]);
  return { trial, keep };
}
