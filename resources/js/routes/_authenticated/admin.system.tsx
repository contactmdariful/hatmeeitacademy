import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { seoHead } from "@/lib/seo";
import { appSettingsQuery, saveAppSettings, type PwaConfig } from "@/lib/app-settings.functions";
import { pwaSchema } from "@/lib/app-settings-schema";
import { auditIntegrationCredentials, integrationsQuery, migrateCredentialKey } from "@/lib/integrations.functions";
import { Section, SettingsHeader, parseZod } from "@/components/admin/settings/parts";
import { TwoFactorCard } from "@/components/security/TwoFactorCard";
import { BackupsCard } from "@/components/security/BackupsCard";

export const Route = createFileRoute("/_authenticated/admin/system")({
  head: () => seoHead({ title: "Security & system", description: "Access, audit, app install details, caches and diagnostics.", path: "/admin/system", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(appSettingsQuery()), context.queryClient.ensureQueryData(integrationsQuery())]),
  component: SystemPage,
});

function PwaForm() {
  const { data } = useSuspenseQuery(appSettingsQuery());
  const [v, setV] = useState<PwaConfig>(data.pwa); const [err, setErr] = useState<string | null>(null);
  const qc = useQueryClient(); const save = useServerFn(saveAppSettings);
  const m = useMutation({
    mutationFn: () => save({ data: { section: "pwa", config: v } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["public", "app-settings"] }); toast.success("App install details saved"); },
    onError: (e: Error) => toast.error(parseZod(e.message)),
  });
  const f = (k: keyof PwaConfig, label: string) => <div className="space-y-1"><Label htmlFor={`pwa-${k}`}>{label}</Label><Input id={`pwa-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>;
  return <Section title="App install (PWA)" description="Name and colours used when the site is added to a phone's home screen. Served from /manifest.webmanifest.">
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const r = pwaSchema.safeParse(v); if (!r.success) return setErr(r.error.issues[0]?.message ?? "Check the form"); setErr(null); m.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-2">{f("name", "App name")}{f("short_name", "Short name")}{f("description", "Description")}{f("theme_color", "Theme colour")}{f("background_color", "Background colour")}</div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save changes"}</Button><Button asChild variant="outline"><a href="/manifest.webmanifest" target="_blank" rel="noreferrer">View manifest</a></Button></div>
    </form>
  </Section>;
}

function SystemPage() {
  const qc = useQueryClient(); const router = useRouter();
  const health = useQuery({ queryKey: ["admin", "health"], queryFn: async () => { const r = await fetch("/api/public/health", { cache: "no-store" }); return { status: r.status, ...(await r.json()) } as { status: number; ok: boolean; db: boolean; ms: number; at: string }; } });
  const { data: integ } = useSuspenseQuery(integrationsQuery());
  const refresh = async () => { await qc.invalidateQueries(); await router.invalidate(); toast.success("Cached data refreshed"); };
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Security & system" description="Who can change what, the change history, app install details and live diagnostics." />
    <Section title="Access & audit" description="Sensitive settings require the Settings permission; every change and provider test is recorded.">
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><Link to="/admin/access">Users, roles & permissions</Link></Button><Button asChild variant="outline" size="sm"><Link to="/admin/audit">Audit log</Link></Button></div>
    </Section>
    <TwoFactorCard />
    <BackupsCard />
    <PwaForm />
    <Section title="Cache" description="Saved changes already refresh automatically. Use this if a page still shows old data in this browser.">
      <Button variant="outline" onClick={refresh}>Refresh cached data</Button>
    </Section>
    <Section title="Diagnostics" actions={<Button size="sm" variant="ghost" onClick={() => health.refetch()} disabled={health.isFetching}>{health.isFetching && <Loader2 className="animate-spin" />}Re-check</Button>}>
      <dl className="grid gap-2 text-sm sm:grid-cols-[180px_1fr]">
        <dt className="text-muted-foreground">App & database</dt><dd>{health.isLoading ? "Checking…" : health.data?.ok ? <Badge>Healthy · {health.data.ms} ms</Badge> : <Badge variant="destructive">Problem{health.data ? ` (${health.data.status})` : ""}</Badge>}</dd>
        <dt className="text-muted-foreground">Providers</dt><dd className="flex flex-wrap gap-1.5">{integ.map((i) => <Badge key={i.key} variant="outline" className={i.state === "verified" ? "text-success" : i.state === "failed" ? "text-destructive" : "text-muted-foreground"}>{i.key}: {i.state.replace("_", " ")}</Badge>)}</dd>
      </dl>
    </Section>
    <CredentialAudit />
  </div>;
}

const effectiveUi = { admin: ["Admin Panel", "text-success"], hosting_fallback: ["Hosting secret only", "text-primary"], admin_unreadable: ["Saved · cannot unlock here", "text-destructive"], missing: ["Missing", "text-muted-foreground"] } as const;

function CredentialAudit() {
  const run = useServerFn(auditIntegrationCredentials);
  const key = useServerFn(migrateCredentialKey);
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: () => run(), onError: (e: Error) => toast.error(e.message) });
  const k = useMutation({
    mutationFn: (action: "migrate" | "rollback") => key({ data: { action } }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["admin", "integrations"] }); m.mutate();
      const x = r as any;
      toast.success(r.action === "migrate" ? `Migrated ${x.migrated.length}, already ${x.already.length}, skipped ${x.unreadable.length + x.verifyFailed.length + x.conflicts.length}` : `Rolled back ${x.reverted.length}, kept ${x.kept.length}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const confirmRun = (a: "migrate" | "rollback") => { if (window.confirm(a === "migrate" ? "Re-encrypt saved credentials with the new key? Old copies are kept." : "Switch back to reading the old-key copies?")) k.mutate(a); };
  const d = m.data;
  return <Section title="Credential audit" description="Read-only check of every provider key on this site. Shows names and status only — never values. Super Admin only."
    actions={<Button size="sm" variant="outline" onClick={() => m.mutate()} disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Run audit</Button>}>
    {d && <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="outline" className={d.currentKeySet ? "text-success" : "text-destructive"}>Current encryption key · {d.currentKeySet ? "set" : "missing"}</Badge>
        <Badge variant="outline" className={d.nextKeySet ? "text-success" : "text-muted-foreground"}>New encryption key · {d.nextKeySet ? "set" : "not added yet"}</Badge>
      </div>
      {d.providers.map((p) => <div key={p.key}>
        <p className="mb-1 font-medium capitalize">{p.key}</p>
        <div className="flex flex-wrap gap-1.5">{p.names.map((n) => { const r = d.rows.find((x) => x.name === n)!; const [label, cls] = effectiveUi[r.effective];
          return <Badge key={n} variant="outline" className={cls}>{n} · {label}{r.stored ? (r.migrated ? " · new key" : " · old key") : ""}{r.stored && r.hostingSecret ? " (+ hosting secret)" : ""}</Badge>; })}</div>
      </div>)}
      {d.currentKeySet && d.nextKeySet && <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <Button size="sm" onClick={() => confirmRun("migrate")} disabled={k.isPending}>{k.isPending && <Loader2 className="animate-spin" />}Re-encrypt with new key</Button>
        <Button size="sm" variant="outline" onClick={() => confirmRun("rollback")} disabled={k.isPending}>Roll back to old key</Button>
      </div>}
    </div>}
  </Section>;
}
