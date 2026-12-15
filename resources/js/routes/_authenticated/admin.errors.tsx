import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { SettingsHeader } from "@/components/admin/settings/parts";
import { resolveError, rwq } from "@/lib/rewards.functions";

export const Route = createFileRoute("/_authenticated/admin/errors")({
  head: () => seoHead({ title: "Website errors", description: "Problems the site ran into.", path: "/admin/errors", noindex: true }),
  component: Page,
});

function Page() {
  const q = useQuery(rwq.errors());
  const qc = useQueryClient();
  const done = useMutation({ mutationFn: resolveError, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "errors"] }) });
  const when = (s: string) => new Date(s.replace(" ", "T") + "Z").toLocaleString();
  return <div className="mx-auto max-w-4xl space-y-4">
    <SettingsHeader title="Website errors" description="Every server problem is recorded here, and super admins get an email (at most once an hour per problem)." />
    {q.isLoading ? <Loader2 className="animate-spin" /> : !q.data?.length ? <p className="text-sm text-muted-foreground">No errors recorded. 🎉</p> : q.data.map((e) => <div key={e.id} className={`admin-card space-y-1 p-4 text-sm ${e.resolved ? "opacity-50" : ""}`}>
      <p className="break-words font-medium">{e.message}</p>
      <p className="text-xs text-muted-foreground">{e.where_at} · {e.occurrences}× · last {when(e.last_at)}</p>
      {!e.resolved && <Button size="sm" variant="outline" onClick={() => done.mutate(e.id)}>Mark as handled</Button>}
    </div>)}
  </div>;
}
