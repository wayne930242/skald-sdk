/** Suggestions shown on setup, not a calendar instance and never a table's current date. */
export interface CalendarDefaults {
  readonly presetId: string;
  readonly alternatives?: readonly string[];
  readonly granularity: "minute" | "hour" | "period";
  readonly startYear?: number;
  readonly startHour?: number;
  readonly era?: string;
}
