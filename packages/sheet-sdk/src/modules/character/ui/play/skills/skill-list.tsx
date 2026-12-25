"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { messagesLocale } from "../messages";
import { SkillFilters } from "./skill-filters";
import { SkillRow, type SkillRowOptions } from "./skill-row";
import { selectSkillRows, type SkillFilter, type SkillGroup, type SkillRowModel } from "./skill-rows";

interface SkillListProps<Row extends SkillRowModel, Id extends string> extends SkillRowOptions<Row> {
  rows: readonly Row[];
  /** The first filter is the default view. */
  filters: readonly [SkillFilter<Row, Id>, ...SkillFilter<Row, Id>[]];
  filterLabel: (id: Id) => string;
  searchPlaceholder?: string;
  searchActions?: ReactNode;
  editHint?: string;
  /** Surround the list with system panels without resetting the search when a panel opens. */
  children?: (list: ReactNode) => ReactNode;
}

export function SkillList<Row extends SkillRowModel, Id extends string>({
  rows, filters, filterLabel, searchPlaceholder, searchActions, editHint, children, ...options
}: SkillListProps<Row, Id>) {
  const t = useTranslations("sheetPlay.skills");
  const locale = messagesLocale(useLocale());
  const { marker, compact, onEdit } = options;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(filters[0].id);
  const { counts, groups } = useMemo(() => selectSkillRows(rows, query, filters, active), [rows, query, filters, active]);
  const pinned = !onEdit && compact && active === filters[0].id && query.trim() === "" ? rows.filter(row => row.pinned && filters[0].test(row)) : [];
  const groupSection = ({ id, names, rows: entries }: SkillGroup<Row>) => (
    <section key={id} className="mb-3 break-inside-avoid-column" aria-label={names[locale]} {...{ [`data-${marker}-skill-group`]: id }}>
      <h3 className="break-after-avoid px-1 pb-1 pt-2 text-xs font-semibold text-muted-foreground">{names[locale]}</h3>
      <ul className="pl-2">
        {entries.map(row => <SkillRow key={row.id} row={row} name={row.names[locale]} {...options} />)}
      </ul>
    </section>
  );
  const list = <>
    <SkillFilters marker={marker} query={query} setQuery={setQuery} placeholder={searchPlaceholder} searchActions={searchActions}
      active={active} setActive={setActive} filters={filters} filterLabel={filterLabel} counts={counts} />
    <div className="@[40rem]:columns-2 @[40rem]:gap-6 @[90rem]:columns-3">
      {pinned.length > 0 && groupSection({ id: "pinned", names: { en: t("pinnedGroup"), "zh-TW": t("pinnedGroup") }, rows: pinned })}
      {groups.map(groupSection)}
    </div>
    {groups.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>}
    {onEdit && editHint && <p className="text-center text-xs text-muted-foreground">{editHint}</p>}
  </>;
  return <div className="@container/skills space-y-3" {...{ [`data-${marker}-skills-tab`]: onEdit ? "edit" : "play" }}>
    {children ? children(list) : list}
  </div>;
}
