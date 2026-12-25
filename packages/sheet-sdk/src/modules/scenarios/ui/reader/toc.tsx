"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type MouseEvent } from "react";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { ScenarioChapter } from "../../domain/document";
import { chapterAnchor, mysteriesAnchor, mysteryAnchor, sceneAnchor, type SceneSearchEntry } from "./reader-text";

export interface TocProps {
  chapters: readonly ScenarioChapter[];
  /** The scenario's mysteries (ADR 0026), listed after the chapters. */
  mysteries?: readonly { id: string; title: string }[];
  query: string;
  onQueryChange: (query: string) => void;
  results: readonly SceneSearchEntry[];
  currentSceneId: string | null;
  /** Called for every entry clicked, with its anchor id. */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>, anchor: string) => void;
  /** As a navigation landmark (the page column), or plain (inside the labelled drawer). */
  landmark: boolean;
}

const linkClass = "block rounded px-2 py-1 text-sm hover:bg-muted";

export function ScenarioToc({ chapters, mysteries = [], query, onQueryChange, results, currentSceneId, onNavigate, landmark }: TocProps) {
  const t = useTranslations("scenarios.reader");
  const searchId = useId();
  const searching = query.trim().length > 0;
  const entry = (anchor: string, label: string, current: boolean, className?: string) => (
    <a
      href={`#${anchor}`}
      aria-current={current ? "location" : undefined}
      onClick={onNavigate ? (event) => onNavigate(event, anchor) : undefined}
      className={cn(linkClass, current && "bg-muted font-medium", className)}
    >
      {label}
    </a>
  );
  const list = searching ? (
    results.length === 0 ? <p className="text-muted-foreground px-2 py-1 text-sm">{t("noResults")}</p> : (
      <ul className="space-y-0.5">
        {results.map((result) => (
          <li key={result.sceneId}>
            {entry(sceneAnchor(result.sceneId), result.sceneTitle, result.sceneId === currentSceneId)}
            <span className="text-muted-foreground block px-2 text-xs">{result.chapterTitle}</span>
          </li>
        ))}
      </ul>
    )
  ) : (
    <ol className="space-y-2">
      {chapters.map((chapter) => (
        <li key={chapter.id}>
          {entry(chapterAnchor(chapter.id), chapter.title, false, "font-semibold")}
          {chapter.scenes.length > 0 && (
            <ol className="ms-3 space-y-0.5">
              {chapter.scenes.map((scene) => (
                <li key={scene.id}>{entry(sceneAnchor(scene.id), scene.title, scene.id === currentSceneId)}</li>
              ))}
            </ol>
          )}
        </li>
      ))}
      {mysteries.length > 0 && (
        <li>
          {entry(mysteriesAnchor(), t("mysteries.heading"), false, "font-semibold")}
          <ol className="ms-3 space-y-0.5">
            {mysteries.map((mystery) => <li key={mystery.id}>{entry(mysteryAnchor(mystery.id), mystery.title, false)}</li>)}
          </ol>
        </li>
      )}
    </ol>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">{t("search")}</label>
        <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 size-4" aria-hidden />
        <Input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("searchPlaceholder")}
          className="ps-8"
        />
      </div>
      {landmark ? <nav aria-label={t("toc")}>{list}</nav> : list}
    </div>
  );
}
