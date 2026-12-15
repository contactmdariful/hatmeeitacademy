import { useQuery } from "@tanstack/react-query";
import { adminPageHistory } from "@/lib/cms.functions";
import { Markdown } from "@/components/site/Markdown";
import { Badge } from "@/components/ui/badge";

export function PageHistory({ id }: { id: string }) {
  const query = useQuery({ queryKey: ["admin", "page-history", id], queryFn: () => adminPageHistory({ data: { id } }) });
  if (query.isPending) return <p className="mt-6 text-sm text-muted-foreground">Loading versions…</p>;
  if (query.isError) return <p role="alert" className="mt-6 text-sm text-destructive">Could not load history. Close and try again.</p>;
  return <div className="mt-6 space-y-4 pb-8">{query.data.map((version) => {
    const snapshot = version.snapshot as Record<string, unknown>;
    return <details key={version.id} className="border-b border-border pb-4">
      <summary className="cursor-pointer space-y-2"><span className="font-semibold">Version {version.version}</span><Badge variant="outline" className="ml-3 capitalize">{String(snapshot["status"])}</Badge><span className="block text-xs text-muted-foreground">{new Date(version.created_at).toLocaleString("en-GB")} · Effective: {snapshot["effective_date"] ? String(snapshot["effective_date"]) : "Not set"}</span></summary>
      <h3 className="mt-5 font-bold">{String(snapshot["title"])}</h3><div className="mt-4"><Markdown>{String(snapshot["body"] ?? "")}</Markdown></div>
    </details>;
  })}</div>;
}