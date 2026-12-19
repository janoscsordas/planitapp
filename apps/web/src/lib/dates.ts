/** Calendar days as "YYYY-MM-DD" strings in the user's time zone. Never pass these to `new Date()`: it reads them as UTC. */
export function toDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function fromDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date!);
}

export function today(offset = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return toDay(date);
}

/** "Ma", "Holnap", "dec. 24.", "2027. jan. 3." */
export function formatDay(day: string): string {
  if (day === today()) return "Ma";
  if (day === today(1)) return "Holnap";
  if (day === today(-1)) return "Tegnap";
  const sameYear = day.slice(0, 4) === today().slice(0, 4);
  return fromDay(day).toLocaleDateString("hu-HU", { year: sameYear ? undefined : "numeric", month: "short", day: "numeric" });
}

/** "14:05", from a full timestamp. */
export const formatTime = (timestamp: string) => new Date(timestamp).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });

const relative = new Intl.RelativeTimeFormat("hu", { numeric: "auto" });

/** "most", "5 perccel ezelőtt", "tegnap", or the day when it's older than a week. */
export function timeAgo(timestamp: string): string {
  const seconds = (Date.now() - new Date(timestamp).getTime()) / 1000;
  if (seconds < 60) return "az imént";
  if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 86_400) return relative.format(-Math.floor(seconds / 3600), "hour");
  if (seconds < 7 * 86_400) return relative.format(-Math.floor(seconds / 86_400), "day");
  return formatDay(toDay(new Date(timestamp)));
}
