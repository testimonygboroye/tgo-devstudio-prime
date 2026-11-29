// Seconds are accepted as a requested interval, but actual execution is bounded by the scheduler polling cadence.\nexport type RecurrenceUnit = "seconds" | "minutes" | "hours" | "days" | "weeks" | "months" | "years";
export type Recurrence = { intervalMinutes?: number; recurrenceUnit?: RecurrenceUnit; recurrenceInterval?: number; scheduleTime?: string; timezone?: string };

function partsAt(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

function localDateTimeToUtc(parts: {year:number;month:number;day:number;hour:number;minute:number}, timezone: string) {
  const target = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const actual = partsAt(new Date(guess), timezone);
    const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute);
    const delta = target - represented;
    if (!delta) break;
    guess += delta;
  }
  return new Date(guess);
}

export function getRecurrenceMinutes(input: Recurrence) {
  const value = Math.max(1, Math.min(3650, Math.floor(Number(input.recurrenceInterval || 1))));
  const unit = input.recurrenceUnit || "minutes";
  const multiplier: Record<RecurrenceUnit, number> = { seconds: 1 / 60, minutes: 1, hours: 60, days: 1440, weeks: 10080, months: 43200, years: 525600 };
  return value * multiplier[unit];
}

export function calculateNextAutomationRun(input: Recurrence, from = new Date()) {
  const timezone = input.timezone || "Africa/Lagos";
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch { throw new Error("Choose a valid IANA time zone, for example Africa/Lagos."); }
  const legacyMinutes = Math.max(15, Number(input.intervalMinutes || 1440));
  const legacyUnit: RecurrenceUnit = legacyMinutes % 43200 === 0 ? "months" : legacyMinutes % 10080 === 0 ? "weeks" : legacyMinutes % 1440 === 0 ? "days" : legacyMinutes % 60 === 0 ? "hours" : "minutes";
  const legacyInterval = legacyUnit === "months" ? legacyMinutes / 43200 : legacyUnit === "weeks" ? legacyMinutes / 10080 : legacyUnit === "days" ? legacyMinutes / 1440 : legacyUnit === "hours" ? legacyMinutes / 60 : legacyMinutes;
  const unit = input.recurrenceUnit || legacyUnit;
  const interval = Math.max(1, Math.min(366, Math.floor(Number(input.recurrenceInterval || legacyInterval))));
  if (unit === "seconds" || unit === "minutes" || unit === "hours") {
    const milliseconds = unit === "seconds" ? interval * 1000 : unit === "minutes" ? interval * 60000 : interval * 3600000;
    return new Date(from.getTime() + milliseconds);
  }
  const current = partsAt(from, timezone);
  const match = /^(?:([01]\d|2[0-3])):([0-5]\d)$/.exec(input.scheduleTime || `${String(current.hour).padStart(2,"0")}:${String(current.minute).padStart(2,"0")}`);
  if (!match) throw new Error("Choose a valid schedule time in 24-hour HH:MM format.");
  const [hour, minute] = [Number(match[1]), Number(match[2])];
  const base = new Date(Date.UTC(current.year, current.month - 1, current.day));
  if (unit === "days") base.setUTCDate(base.getUTCDate() + interval);
  if (unit === "weeks") base.setUTCDate(base.getUTCDate() + interval * 7);
  if (unit === "months" || unit === "years") {
    const originalDay = base.getUTCDate();
    base.setUTCDate(1); if (unit === "months") base.setUTCMonth(base.getUTCMonth() + interval); else base.setUTCFullYear(base.getUTCFullYear() + interval);
    const lastDay = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    base.setUTCDate(Math.min(originalDay, lastDay));
  }
  let next = localDateTimeToUtc({ year: base.getUTCFullYear(), month: base.getUTCMonth() + 1, day: base.getUTCDate(), hour, minute }, timezone);
  if (next <= from) {
    const again = new Date(base);
    if (unit === "days") again.setUTCDate(again.getUTCDate() + interval);
    if (unit === "weeks") again.setUTCDate(again.getUTCDate() + interval * 7);
    if (unit === "months" || unit === "years") { const day = again.getUTCDate(); again.setUTCDate(1); if (unit === "months") again.setUTCMonth(again.getUTCMonth() + interval); else again.setUTCFullYear(again.getUTCFullYear() + interval); again.setUTCDate(Math.min(day, new Date(Date.UTC(again.getUTCFullYear(), again.getUTCMonth() + 1, 0)).getUTCDate())); }
    next = localDateTimeToUtc({ year: again.getUTCFullYear(), month: again.getUTCMonth() + 1, day: again.getUTCDate(), hour, minute }, timezone);
  }
  return next;
}
