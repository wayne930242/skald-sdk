"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";

interface SkillFilterControls<Id extends string> {
  marker: string;
  query: string;
  setQuery: (next: string) => void;
  placeholder?: string;
  searchActions?: ReactNode;
  filters: readonly { id: Id }[];
  filterLabel: (id: Id) => string;
  counts: Record<Id, number>;
  active: Id;
  setActive: (id: Id) => void;
}

export function SkillFilters<Id extends string>({ marker, query, setQuery, placeholder, searchActions, filters, filterLabel, counts, active, setActive }: SkillFilterControls<Id>) {
  const t = useTranslations("sheetPlay.skills");
  const searchBox = (
    <div className={searchActions ? "relative min-w-0 flex-1" : "relative"}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder ?? t("searchLabel")} aria-label={t("searchLabel")}
        className="h-11 w-full rounded-xl border border-border bg-muted/40 pl-9 pr-11 text-base [&::-webkit-search-cancel-button]:hidden" />
      {query && (
        <button type="button" aria-label={t("clear")} onClick={() => setQuery("")} className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
  return <>
    {searchActions ? <div className="flex items-center gap-2">{searchBox}{searchActions}</div> : searchBox}
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("filters")}>
      {filters.map(({ id }) => (
        <button key={id} type="button" aria-pressed={active === id} onClick={() => setActive(id)}
          className="group inline-flex min-h-11 items-center rounded-full" {...{ [`data-${marker}-skill-filter`]: id }}>
          <span className={cn(
            "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm",
            active === id ? "border-foreground bg-foreground font-medium text-background" : "border-border group-hover:bg-muted",
          )}>
            {filterLabel(id)}<span className="tabular-nums">{counts[id]}</span>
          </span>
        </button>
      ))}
    </div>
  </>;
}
