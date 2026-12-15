import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getResource } from "@/lib/cms-config";
import { ResourceForm, type Row } from "./ResourceManager";
import { PageHistory } from "./PageHistory";

export function ResourceEditorPage({ resource, row, policiesOnly = false }: { resource: string; row: Row | null; policiesOnly?: boolean }) {
  const navigate = useNavigate();
  const [historyOpen, setHistoryOpen] = useState(false);
  const def = getResource(resource);
  if (!def) return null;
  const back = () => policiesOnly ? navigate({ to: "/admin/policies" }) : navigate({ to: "/admin/content/$resource", params: { resource } });
  const saved = (record: Row) => {
    if (!row) void navigate({ to: "/admin/content/$resource/$id/edit", params: { resource, id: record.id }, replace: true });
  };
  return <div className="mx-auto w-full max-w-6xl min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button variant="outline" size="icon" className="shrink-0" onClick={back} aria-label="Back to list" title="Back to list"><ArrowLeft /></Button>
        <div className="min-w-0"><p className="mb-1 text-xs font-medium text-muted-foreground">{policiesOnly ? "Policies" : def.label}</p><h1 className="break-words text-2xl font-bold">{row ? `Edit ${def.singular}` : `New ${def.singular}`}</h1></div>
      </div>
      <div className="flex items-center gap-3">
        {row && def.statusField && <Badge variant="secondary" className="capitalize">{String(row[def.statusField] ?? "draft")}</Badge>}
        {row && resource === "pages" && <Button variant="outline" onClick={() => setHistoryOpen(!historyOpen)} aria-expanded={historyOpen}><History className="h-4 w-4" />Version history</Button>}
      </div>
    </div>
    {historyOpen && row && <section className="border-b border-border py-6"><h2 className="mb-4 text-lg font-semibold">Version history</h2><PageHistory id={row.id} /></section>}
    <ResourceForm key={`${resource}:${row?.id ?? "new"}`} resource={resource} def={def} row={row} onDone={back} onSaved={saved} fullPage />
  </div>;
}