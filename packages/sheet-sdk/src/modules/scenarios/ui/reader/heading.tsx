"use client";

import { createContext, useContext, type ComponentProps } from "react";

/**
 * The level of the scenario's title: 1 on its library page, where it heads the page; 3 in the
 * table's 劇本 tab, under the tab's h2. Chapters, scenes and block headings follow from it.
 */
export type ScenarioHeadingLevel = 1 | 2 | 3 | 4;

const ScenarioHeadingContext = createContext<ScenarioHeadingLevel>(1);

export const ScenarioHeadingProvider = ScenarioHeadingContext.Provider;

type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

/**
 * A heading `depth` levels below the scenario's title (0 is the title, 1 a chapter, 2 a scene).
 * Past h6 it stays a heading of its level through ARIA, so the outline never flattens.
 */
export function ScenarioHeading({ depth, ...props }: { depth: number } & ComponentProps<"h2">) {
  const level = useContext(ScenarioHeadingContext) + depth;
  if (level > 6) return <p role="heading" aria-level={level} {...props} />;
  const Tag = `h${level}` as HeadingTag;
  return <Tag {...props} />;
}
