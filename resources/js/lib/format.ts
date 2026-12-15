export function formatBdt(n: number | string): string {
  return `৳${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** Stable publication labels: the server and every browser use the same day. */
export function formatPublicationDate(value: string, month: "short" | "long" = "short"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month, year: "numeric", timeZone: "UTC" });
}
