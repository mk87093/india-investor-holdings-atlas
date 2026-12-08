const indiaTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function indiaParts(date: Date) {
  const parts = indiaTime.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: value("weekday"),
    date: `${value("year")}-${value("month")}-${value("day")}`,
    minuteOfDay: Number(value("hour")) * 60 + Number(value("minute")),
  };
}

export function isNseMarketOpen(date = new Date()): boolean {
  const { weekday, minuteOfDay } = indiaParts(date);
  const weekdaySession = weekday !== "Sat" && weekday !== "Sun";
  return weekdaySession && minuteOfDay >= 9 * 60 + 15 && minuteOfDay < 15 * 60 + 30;
}

export function isCurrentNseSession(timestampSeconds: number, now = new Date()): boolean {
  if (!Number.isFinite(timestampSeconds) || timestampSeconds <= 0) return false;
  const quoteDate = indiaParts(new Date(timestampSeconds * 1000)).date;
  return quoteDate === indiaParts(now).date;
}

function previousWeekday(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  do {
    day.setUTCDate(day.getUTCDate() - 1);
  } while (day.getUTCDay() === 0 || day.getUTCDay() === 6);
  return day.toISOString().slice(0, 10);
}

export function nseDisplaySessionDate(now = new Date()): string {
  const { weekday, date, minuteOfDay } = indiaParts(now);
  if (weekday === "Sat" || weekday === "Sun" || minuteOfDay < 9 * 60 + 15) {
    return previousWeekday(date);
  }
  return date;
}

export function isDisplayableNseSession(timestampSeconds: number, now = new Date()): boolean {
  if (!Number.isFinite(timestampSeconds) || timestampSeconds <= 0) return false;
  const quoteDate = indiaParts(new Date(timestampSeconds * 1000)).date;
  return quoteDate === nseDisplaySessionDate(now);
}

export function formatNseSessionDate(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function scannerUnavailableMessage(now = new Date()): string {
  if (!isNseMarketOpen(now)) {
    return `NSE market is closed. No data is available for the latest session (${nseDisplaySessionDate(now)}); earlier results are not shown.`;
  }
  return "Fresh market quotes are unavailable for today's NSE session. No previous results are shown.";
}