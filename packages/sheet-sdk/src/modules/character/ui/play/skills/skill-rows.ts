export interface SkillNames {
  en: string;
  "zh-TW": string;
}

interface CategorizedSkill {
  names: SkillNames;
  category: string;
  categoryNames: SkillNames;
}

export interface SkillRowModel extends CategorizedSkill {
  id: string;
  value: number;
  marked: boolean;
  canMark: boolean;
  pinned?: boolean;
}

export interface SkillFilter<Row, Id extends string = string> {
  id: Id;
  test: (row: Row) => boolean;
}

export interface SkillGroup<Row> {
  id: string;
  names: SkillNames;
  rows: Row[];
}

const normalize = (text: string) => text.normalize("NFKC").trim().toLowerCase();

/** Count search matches for every filter, then group the active subset in the caller's order. */
export function selectSkillRows<Row extends CategorizedSkill, Id extends string>(
  rows: readonly Row[], query: string, filters: readonly SkillFilter<Row, Id>[], active?: NoInfer<Id>,
) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const counts = Object.fromEntries(filters.map(({ id }) => [id, 0])) as Record<Id, number>;
  const groups = new Map<string, SkillGroup<Row>>();
  for (const row of rows) {
    const text = normalize([row.names["zh-TW"], row.names.en, row.categoryNames["zh-TW"], row.categoryNames.en].join(" "));
    if (!words.every(word => text.includes(word))) continue;
    let include = active === undefined;
    for (const { id, test } of filters) {
      if (!test(row)) continue;
      counts[id]++;
      if (id === active) include = true;
    }
    if (!include) continue;
    const group = groups.get(row.category) ?? { id: row.category, names: row.categoryNames, rows: [] as Row[] };
    group.rows.push(row);
    groups.set(row.category, group);
  }
  return { counts, groups: [...groups.values()] };
}
