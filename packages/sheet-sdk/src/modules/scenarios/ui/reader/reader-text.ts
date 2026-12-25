/**
 * Pure helpers of the GM reader: anchor ids and the plain text a scene search matches.
 */
import type { Block, ScenarioLocaleText } from "../../domain/document";

export const chapterAnchor = (id: string) => `chapter-${id}`;
export const sceneAnchor = (id: string) => `scene-${id}`;
export const mysteriesAnchor = () => "mysteries";
export const mysteryAnchor = (id: string) => `mystery-${id}`;

/** The text of a block tree, for search: text, code and image alt, without markup. */
export function blocksText(blocks: readonly Block[]): string {
  const parts: string[] = [];
  const stack: Block[] = [...blocks].reverse();
  while (stack.length) {
    const block = stack.pop()!;
    if (block.type === "text" || block.type === "code") parts.push(block.value);
    else if (block.type === "image") parts.push(block.alt);
    else if ("children" in block) for (let index = block.children.length - 1; index >= 0; index -= 1) stack.push(block.children[index]);
  }
  return parts.join(" ");
}

export interface SceneSearchEntry {
  chapterId: string;
  chapterTitle: string;
  sceneId: string;
  sceneTitle: string;
  /** Title and text, lower-cased for matching. */
  haystack: string;
}

export function sceneSearchIndex(text: ScenarioLocaleText): SceneSearchEntry[] {
  return text.chapters.flatMap((chapter) => chapter.scenes.map((scene) => ({
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    sceneId: scene.id,
    sceneTitle: scene.title,
    haystack: `${scene.title} ${blocksText(scene.blocks)}`.toLocaleLowerCase(),
  })));
}

export const SEARCH_RESULT_LIMIT = 100;

export function searchScenes(index: readonly SceneSearchEntry[], query: string): SceneSearchEntry[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [];
  return index.filter((entry) => entry.haystack.includes(needle)).slice(0, SEARCH_RESULT_LIMIT);
}

/** localStorage key of the last-read scene for one reader scope (user and item, or user and table). */
export const lastReadKey = (scope: string) => `skald.scenario.lastRead:${scope}`;
