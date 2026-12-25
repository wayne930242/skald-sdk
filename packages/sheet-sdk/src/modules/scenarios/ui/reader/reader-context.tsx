"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ScenarioDocument, ScenarioImage, ScenarioLocaleText } from "../../domain/document";

export type ScenarioCardRef = { kind: "npc" | "location"; id: string };

export interface ScenarioReaderContextValue {
  text: ScenarioLocaleText;
  inventory?: ScenarioDocument["inventory"];
  images: Record<string, ScenarioImage>;
  /** The item's folder in the public library-assets bucket, ending in "/". */
  assetBaseUrl: string;
  /** Local trials resolve compiled paths only. A miss must not fall back to storage. */
  localImageUrl?: (assetPath: string) => string | undefined;
  openCard: (card: ScenarioCardRef) => void;
  /** The host's action on an NPC card, such as adding it to the table (S5). */
  renderNpcAction?: (npcId: string) => ReactNode;
}

const ScenarioReaderContext = createContext<ScenarioReaderContextValue | null>(null);

export const ScenarioReaderProvider = ScenarioReaderContext.Provider;

export function useScenarioReader(): ScenarioReaderContextValue {
  const value = useContext(ScenarioReaderContext);
  if (!value) throw new Error("useScenarioReader outside ScenarioReader");
  return value;
}
