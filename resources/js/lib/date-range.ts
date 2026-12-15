// Dashboard date ranges are whole calendar days in Dhaka time (UTC+6), inclusive of both ends.
export type RangePreset = "today" | "7d" | "30d" | "month" | "year" | "custom";
export const rangeLabels: Record<RangePreset, string> = { today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", year: "This year", custom: "Custom range" };
const DHAKA = 6 * 3600_000;
export const dhakaDay = (now = Date.now()) => new Date(now + DHAKA).toISOString().slice(0, 10);
const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

export function presetRange(preset: Exclude<RangePreset, "custom">, now = Date.now()) {
  const to = dhakaDay(now);
  const from = preset === "today" ? to : preset === "7d" ? shift(to, -6) : preset === "30d" ? shift(to, -29) : preset === "month" ? `${to.slice(0, 7)}-01` : `${to.slice(0, 4)}-01-01`;
  return { from, to };
}
/** UTC instants for [from 00:00 Dhaka, day after `to` 00:00 Dhaka). */
export function rangeBounds(from: string, to: string) {
  return { start: new Date(`${from}T00:00:00+06:00`).toISOString(), end: new Date(`${shift(to, 1)}T00:00:00+06:00`).toISOString() };
}
export function validRange(from: string, to: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to && (Date.parse(to) - Date.parse(from)) / 86400_000 <= 366;
}
/** Zero-fills a per-day series so every day in the range has a value. */
export function fillDays(rows: { day: string; count: number }[], from: string, to: string) {
  const map = new Map(rows.map(r => [r.day, Number(r.count)]));
  const out: { day: string; count: number }[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) out.push({ day: d, count: map.get(d) ?? 0 });
  return out;
}
