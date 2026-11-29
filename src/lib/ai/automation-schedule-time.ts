export type AutomationScheduleTimeInput = {
  scheduleTime?: string | null;
  timezone?: string | null;
  intervalMinutes?: number | null;
};

function partsFor(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return { year: value("year"), month: value("month"), day: value("day"), hour: value("hour"), minute: value("minute"), second: value("second") };
}

function localDateTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidate = new Date(wallClockAsUtc);
  // Iteratively correct the UTC guess using the target timezone's actual offset.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = partsFor(candidate, timeZone);
    const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second, 0);
    candidate = new Date(wallClockAsUtc - (localAsUtc - candidate.getTime()));
  }
  return candidate;
}

export function getNextAutomationRunAt(schedule: AutomationScheduleTimeInput, now = new Date()) {
  const timeZone = schedule.timezone || "Africa/Lagos";
  const match = String(schedule.scheduleTime || "").match(/^(\\d{2}):(\\d{2})$/);
  if (match) {
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const localNow = partsFor(now, timeZone);
      let candidate = localDateTimeToUtc(localNow.year, localNow.month, localNow.day, hour, minute, timeZone);
      if (candidate.getTime() <= now.getTime()) {
        const nextLocalDate = new Date(Date.UTC(localNow.year, localNow.month - 1, localNow.day + 1));
        candidate = localDateTimeToUtc(nextLocalDate.getUTCFullYear(), nextLocalDate.getUTCMonth() + 1, nextLocalDate.getUTCDate(), hour, minute, timeZone);
      }
      return candidate;
    }
  }
  const intervalMinutes = Math.max(15, Math.min(10080, Number(schedule.intervalMinutes) || 1440));
  return new Date(now.getTime() + intervalMinutes * 60000);
}
