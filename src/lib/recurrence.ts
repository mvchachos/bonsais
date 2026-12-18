export type Recurrence = "once" | "daily" | "weekly" | "monthly" | "yearly";

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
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

    return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, daysInMonth(targetYear, targetMonth))));
  }

  const days = recurrence === "weekly" ? index * 7 : recurrence === "daily" ? index : 0;

  return new Date(Date.UTC(year, month, day + days));
}
