export type Recurrence = "once" | "daily" | "weekly" | "monthly" | "yearly";

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);

  return date;
}

function daysInMonth(year: number, month: number): number {
  return utcDate(year, month + 1, 0).getUTCDate();
}

/**
 * Returns an occurrence by index, preserving the original day when a month
 * temporarily has fewer days.
 */
export function occurrence(start: Date, recurrence: Recurrence, index: number): Date {
  if (!Number.isInteger(index) || index < 0 || !Number.isFinite(start.getTime())) {
    throw new Error("Invalid recurrence input");
  }
  if (!["once", "daily", "weekly", "monthly", "yearly"].includes(recurrence)) {
    throw new Error("Invalid recurrence");
  }
  if (recurrence === "once" && index > 0) {
    throw new Error("A one-time reminder has only one occurrence");
  }

  const year = start.getUTCFullYear();
  const month = start.getUTCMonth();
  const day = start.getUTCDate();

  if (recurrence === "monthly" || recurrence === "yearly") {
    const totalMonths = year * 12 + month + index * (recurrence === "yearly" ? 12 : 1);
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = totalMonths % 12;

    return utcDate(targetYear, targetMonth, Math.min(day, daysInMonth(targetYear, targetMonth)));
  }

  const days = recurrence === "weekly" ? index * 7 : recurrence === "daily" ? index : 0;

  return utcDate(year, month, day + days);
}

export function occurrencesBetween(
  start: Date,
  recurrence: Recurrence,
  from: Date,
  through: Date,
  limit: number,
): { dates: Date[]; hasMore: boolean } {
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(through.getTime()) ||
      !Number.isInteger(limit) || limit < 1) {
    throw new Error("Invalid occurrence range");
  }

  const first = occurrence(start, recurrence, 0);
  if (from > through || first > through) return { dates: [], hasMore: false };

  let index = 0;
  if (recurrence === "daily" || recurrence === "weekly") {
    const interval = recurrence === "daily" ? 1 : 7;
    index = Math.max(0, Math.floor((from.getTime() - first.getTime()) / (interval * 86_400_000)));
  } else if (recurrence === "monthly" || recurrence === "yearly") {
    const months = (from.getUTCFullYear() - first.getUTCFullYear()) * 12 +
      from.getUTCMonth() - first.getUTCMonth();
    index = Math.max(0, Math.floor(months / (recurrence === "monthly" ? 1 : 12)));
  }

  const dates: Date[] = [];
  while (recurrence !== "once" || index === 0) {
    const date = occurrence(first, recurrence, index);
    if (date > through) break;
    if (date >= from) {
      if (dates.length === limit) return { dates, hasMore: true };
      dates.push(date);
    }
    index++;
  }

  return { dates, hasMore: false };
}
