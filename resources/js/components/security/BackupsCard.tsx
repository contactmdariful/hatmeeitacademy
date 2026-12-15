import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { backupsQuery, createBackup } from "@/lib/security.functions";

const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

/** Database backups (super admin only): automatic every night, plus "Back up now" and downloads. */
export function BackupsCard() {
  const qc = useQueryClient();
  const q = useQuery(backupsQuery());
  const m = useMutation({ mutationFn: () => createBackup(), onSuccess: (r) => { toast.success(`Backup ready (${kb(r.size)})`); void qc.invalidateQueries({ queryKey: ["admin", "backups"] }); }, onError: (e: Error) => toast.error(e.message) });
  if (q.isError) return null; // not a super admin
  return <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="font-semibold">Database backups</h2><p className="text-sm text-muted-foreground mt-1">A backup of this website's database is made automatically every night at 3:17 AM (newest {q.data?.keep ?? 14} kept on the server). Download one now and then and keep it somewhere safe (Google Drive, a USB drive).</p></div>
      <Button size="sm" onClick={() => m.mutate()} disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Back up now</Button>
    </div>
    {q.isLoading ? <Loader2 className="animate-spin" /> : q.data?.backups.length ? <ul className="divide-y divide-border text-sm">{q.data.backups.map((b) => <li key={b.name} className="flex items-center justify-between py-2"><span><span className="font-mono">{b.name}</span> <span className="text-muted-foreground">· {kb(b.size)} · {new Date(b.created_at).toLocaleString()}</span></span><Button asChild size="sm" variant="ghost"><a href={`/_backup/${b.name}`}><Download className="h-4 w-4" />Download</a></Button></li>)}</ul> : <p className="text-sm text-muted-foreground">No backups yet.</p>}
  </section>;
}
