const storeTimeZone = "Africa/Cairo";

export function isStoreOpen(at: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: storeTimeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
    throw new Error("Tidak dapat menentukan waktu operasional Kairo.");
  }
  const minutesSinceMidnight = hour * 60 + minute;
  return minutesSinceMidnight >= 11 * 60 && minutesSinceMidnight <= 19 * 60 + 30;
}
