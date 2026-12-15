import { rpc } from "@/shims/rpc";

/** CSV export and bulk enrollment. Handlers: app/Rpc/Handlers/DataHandlers.php. */
export type BulkResult = { enrolled: number; created: number; already: number; in_batch: number; failed: { line: number; why: string }[] };
export const exportCsv = (d: { kind: "students" | "enrollments" | "orders"; courseId?: string }) => rpc<{ filename: string; csv: string }>("lib/data.functions:exportCsv", d);
export const bulkEnroll = (d: { courseId: string; batchId?: string; csv: string; createMissing: boolean }) => rpc<BulkResult>("lib/data.functions:bulkEnroll", d);

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
