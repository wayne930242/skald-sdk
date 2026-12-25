import { parseCalendarPreset } from "../../domain/preset";

const periods = [
  { id: "dawn", name: "Dawn", fromHour: 5 },
  { id: "day", name: "Day", fromHour: 7 },
  { id: "dusk", name: "Dusk", fromHour: 17 },
  { id: "night", name: "Night", fromHour: 19 },
];
const common = { v: 1, periods, moons: [] };
const metadata = { holidays: [], assumptions: [], sources: [] };
const civil = {
  ...common,
  kind: "civil",
  era: "",
  yearZero: true,
  weekRestartsEachMonth: false,
  weekdays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
    (name) => ({ id: name.toLowerCase(), name }),
  ),
};
const gregorianDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const gregorianMonths = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const publicCalendarPresets = [
  {
    ...metadata,
    id: "relative",
    definition: { ...common, kind: "relative" },
  },
  {
    ...metadata,
    id: "gregorian",
    definition: {
      ...civil,
      epochYear: 1970,
      epochWeekday: 3,
      leap: { kind: "gregorian", target: "february", addDays: 1 },
      segments: gregorianMonths.map((name, i) => ({
        kind: "month",
        id: name.toLowerCase(),
        name,
        days: gregorianDays[i],
        inWeek: true,
      })),
    },
  },
  {
    ...metadata,
    id: "generic-fantasy",
    definition: {
      ...civil,
      epochYear: 1,
      epochWeekday: 0,
      leap: null,
      segments: Array.from({ length: 12 }, (_, i) => ({
        kind: "month",
        id: `month-${i + 1}`,
        name: `Month ${i + 1}`,
        days: 30,
        inWeek: true,
      })),
    },
  },
].map(parseCalendarPreset);
