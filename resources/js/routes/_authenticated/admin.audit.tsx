import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAuditLogs } from "@/lib/access.functions";
import { queryKeys } from "@/lib/query-keys";
import { seoHead } from "@/lib/seo";

const auditQuery = () => queryOptions({ queryKey: queryKeys.auditLogs, queryFn: () => listAuditLogs() });

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => seoHead({ title: "Audit log", description: "Review recorded changes at Hatmee IT Academy.", path: "/admin/audit", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(auditQuery()),
  component: AuditPage,
});

function AuditPage() {
  const { data } = useSuspenseQuery(auditQuery());
  return (
    <div>
      <h1 className="text-2xl font-bold">Audit log</h1>
      <p className="mt-1 text-sm text-muted-foreground">The latest 100 sensitive changes.</p>
      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow><TableHead>When</TableHead><TableHead>Action</TableHead><TableHead>Item</TableHead><TableHead>By</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nothing recorded yet.</TableCell></TableRow>}
            {data.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-sm">{new Date(l.created_at).toLocaleString()}</TableCell>
                <TableCell>{l.action}</TableCell>
                <TableCell className="text-sm">{l.entity_type}{l.entity_id ? ` · ${l.entity_id.slice(0, 8)}` : ""}</TableCell>
                <TableCell className="font-mono text-xs">{l.actor_id?.slice(0, 8) ?? "system"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
