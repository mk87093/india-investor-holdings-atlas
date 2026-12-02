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

export function scannerUnavailableMessage(now = new Date()): string {
  if (!isNseMarketOpen(now)) {
    return "NSE market is closed. Fresh data will appear during the next trading session.";
  }
  return "Fresh market quotes are unavailable for today's NSE session. No previous results are shown.";
}