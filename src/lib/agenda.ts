import { occurrence, occurrencesBetween, type Recurrence } from "./recurrence.ts";

export const recurrences = ["once", "daily", "weekly", "monthly", "yearly"] as const;

export function isRecurrence(value: string): value is Recurrence {
  return recurrences.some((item) => item === value);
}

export function calendarDate(timezone: string, now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Unable to determine calendar date");

  return new Date(`${year.padStart(4, "0")}-${month}-${day}T00:00:00.000Z`);
}

export function pendingDates(
  start: Date,
  recurrence: Recurrence,
  completed: Date[],
  through: Date,
  limit: number,
  after: Date = start,
): { dates: Date[]; hasMore: boolean } {
  const done = new Set(completed.map((date) => date.toISOString().slice(0, 10)));
  const dates: Date[] = [];
  let from = after > start ? after : start;

  while (from <= through) {
    const batch = occurrencesBetween(start, recurrence, from, through, Math.min(128, done.size + limit + 1));
    for (const date of batch.dates) {
      if (!done.has(date.toISOString().slice(0, 10))) {
        if (dates.length === limit) return { dates, hasMore: true };
        dates.push(date);
      }
    }
    if (!batch.hasMore) break;
    from = new Date(batch.dates[batch.dates.length - 1].getTime() + 86_400_000);
  }

  return { dates, hasMore: false };
}

export function isOccurrence(start: Date, recurrence: Recurrence, date: Date): boolean {
  return occurrencesBetween(start, recurrence, date, date, 1).dates.length === 1;
}

export function plusDays(date: Date, days: number): Date {
  return occurrence(date, "daily", days);
}
