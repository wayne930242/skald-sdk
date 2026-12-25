import { isUnitCoordinate } from "./coordinates";

const DAY = 24 * 60;

/** A nonempty trip takes at least one whole game minute. */
export const roundedTravelMinutes = (minutes: number) => Math.max(1, Math.round(minutes));

/** No stop is charged for arriving exactly at the end of a travel day. */
export function elapsedTravelTime(moving: number, daily: number, overnight: boolean) {
  const nights = overnight ? Math.max(0, Math.ceil(moving / daily) - 1) : null;
  return { elapsedMinutes: moving + (nights ?? 0) * (DAY - daily), nights };
}

interface TravelDay {
  readonly totalHours: number;
  readonly hoursPerDay: number;
  readonly nights: number | null;
}

/** A successful map estimate fixes one schedule for the whole route, not a new day per slider move. */
export function travelTimeline({ totalHours, hoursPerDay, nights }: TravelDay) {
  const exactMinutes = totalHours * 60;
  const movingMinutes = roundedTravelMinutes(exactMinutes);
  const daily = hoursPerDay * 60;
  const overnight = nights !== null;
  const end = elapsedTravelTime(movingMinutes, daily, overnight).elapsedMinutes;
  if (!(exactMinutes > 0) || !Number.isSafeInteger(movingMinutes) || !Number.isSafeInteger(daily)
      || daily <= 0 || daily > DAY || !Number.isSafeInteger(end)) throw new RangeError("Invalid travel schedule");
  return {
    at(progress: number) {
      if (!isUnitCoordinate(progress)) throw new RangeError("Invalid route progress");
      const moving = progress === 0 ? 0 : roundedTravelMinutes(exactMinutes * progress);
      return elapsedTravelTime(moving, daily, overnight);
    },
    progressAtElapsed(minutes: number) {
      if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > end) throw new RangeError("Time outside journey");
      if (minutes === end) return 1;
      if (minutes === 0) return 0;
      const moving = overnight ? Math.floor(minutes / DAY) * daily + Math.min(minutes % DAY, daily) : minutes;
      return moving / exactMinutes;
    },
  };
}
