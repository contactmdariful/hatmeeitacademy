import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { seoHead } from "@/lib/seo";
import { appSettingsQuery, saveAppSettings, type SeoConfig } from "@/lib/app-settings.functions";
import { seoSchema } from "@/lib/app-settings-schema";
import { Section, SettingsHeader, parseZod } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/seo-settings")({
  head: () => seoHead({ title: "SEO settings", description: "Indexing, robots.txt, canonical address, sitemap and verification.", path: "/admin/seo-settings", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(appSettingsQuery()),
  component: SeoSettings,
});

function SeoSettings() {
  const { data } = useSuspenseQuery(appSettingsQuery());
  const [v, setV] = useState<SeoConfig>(data.seo);
  const [err, setErr] = useState<string | null>(null);
  const qc = useQueryClient(); const save = useServerFn(saveAppSettings);
  const m = useMutation({
    mutationFn: () => save({ data: { section: "seo", config: v } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["public", "app-settings"] }); toast.success("SEO settings saved"); },
    onError: (e: Error) => toast.error(parseZod(e.message)),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = seoSchema.safeParse(v);
    if (!r.success) { setErr(r.error.issues[0]?.message ?? "Check the form"); return; }
    setErr(null); m.mutate();
  };
  const set = <K extends keyof SeoConfig>(k: K, x: SeoConfig[K]) => setV({ ...v, [k]: x });
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="SEO settings" description="Site-wide search engine controls. Page titles and descriptions are edited on each course, post and page." />
    <form onSubmit={submit} className="space-y-5">
      <Section title="Indexing & robots.txt" description="Admin, dashboard and sign-in pages are always blocked.">
        <div className="flex items-center gap-2"><Switch id="idx" checked={v.indexing_enabled} onCheckedChange={(x) => set("indexing_enabled", x)} /><Label htmlFor="idx">Allow search engines to index the site</Label></div>
        <div className="space-y-1"><Label htmlFor="dis">Extra blocked paths (one per line)</Label><Textarea id="dis" rows={3} value={v.extra_disallow} placeholder="/drafts" onChange={(e) => set("extra_disallow", e.target.value)} /></div>
      </Section>
      <Section title="Canonical address" description="Used in robots.txt and the sitemap. Leave empty to use https://hatmeeitacademy.com.">
        <Input aria-label="Canonical address" value={v.canonical_origin} placeholder="https://hatmeeitacademy.com" onChange={(e) => set("canonical_origin", e.target.value.trim())} />
      </Section>
      <Section title="Webmaster verification" description="Paste only the code from the meta tag. It is added to every page.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="gv">Google Search Console</Label><Input id="gv" value={v.google_verification} onChange={(e) => set("google_verification", e.target.value.trim())} /></div>
          <div className="space-y-1"><Label htmlFor="bv">Bing Webmaster Tools</Label><Input id="bv" value={v.bing_verification} onChange={(e) => set("bing_verification", e.target.value.trim())} /></div>
        </div>
      </Section>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save changes"}</Button>
    </form>
    <Section title="Generated files & redirects">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm"><a href="/robots.txt" target="_blank" rel="noreferrer">View robots.txt</a></Button>
        <Button asChild variant="outline" size="sm"><a href="/sitemap.xml" target="_blank" rel="noreferrer">View sitemap.xml</a></Button>
        <Button asChild variant="outline" size="sm"><Link to="/admin/content/$resource" params={{ resource: "redirects" }}>Manage redirects</Link></Button>
      </div>
    </Section>
  </div>;
}
