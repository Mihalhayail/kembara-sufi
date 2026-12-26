const storeTimeZone = "Africa/Cairo";

function timeToMinutes(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(value);
  if (!match) throw new Error("Format jam operasional tidak valid.");
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isSaturdayInCairo(at: Date) {
  return new Intl.DateTimeFormat("en", {
    timeZone: storeTimeZone,
    weekday: "long",
  }).format(at) === "Saturday";
}

export function isStoreOpen(at: Date, opensAt: string, closesAt: string, temporarilyClosed = false, saturdayOpen = false) {
  if (temporarilyClosed) return false;
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: storeTimeZone,
    hour: "2-digit",
    minute: "2-digit",
    weekday: "long",
    hourCycle: "h23",
  }).formatToParts(at);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
    throw new Error("Tidak dapat menentukan waktu operasional Kairo.");
  }
  if (weekday === "Saturday" && !saturdayOpen) return false;
  const minutesSinceMidnight = hour * 60 + minute;
  const openingMinute = timeToMinutes(opensAt);
  const closingMinute = timeToMinutes(closesAt);
  if (openingMinute === closingMinute) throw new Error("Jam buka dan tutup tidak boleh sama.");
  return openingMinute < closingMinute
    ? minutesSinceMidnight >= openingMinute && minutesSinceMidnight < closingMinute
    : minutesSinceMidnight >= openingMinute || minutesSinceMidnight < closingMinute;
}
