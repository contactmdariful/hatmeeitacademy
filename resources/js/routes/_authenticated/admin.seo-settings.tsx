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
import { ImageField } from "@/components/admin/ImageField";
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
    mutationFn: (config: SeoConfig) => save({ data: { section: "seo", config } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["public", "app-settings"] }); toast.success("SEO settings saved"); },
    onError: (e: Error) => toast.error(parseZod(e.message)),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = seoSchema.safeParse(v);
    if (!r.success) { setErr(r.error.issues[0]?.message ?? "Check the form"); return; }
    setErr(null); setV(r.data); m.mutate(r.data);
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
      <Section title="Link preview image (WhatsApp, Facebook, Messenger)" description="Shown when someone shares your website link. Best size 1200×630. Leave empty to use your logo. Course and blog links use their own cover image.">
        <ImageField id="share_image" value={v.share_image} onChange={(x) => set("share_image", x)} />
      </Section>
      <Section title="Google verification" description="Use either one. Save here first, then press Verify in Google Search Console.">
        <div className="space-y-4">
          <div className="space-y-1"><Label htmlFor="gv">Option 1: HTML tag</Label><Input id="gv" value={v.google_verification} placeholder='Paste the whole <meta name="google-site-verification" …> tag, or just the code' onChange={(e) => set("google_verification", e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="gf">Option 2: HTML file</Label>
            <Input id="gf" value={v.google_file} placeholder="google1234abcd.html" onChange={(e) => set("google_file", e.target.value.trim())} />
            <label className="inline-block cursor-pointer pt-1 text-xs text-primary underline">Or choose the file Google gave you
              <input type="file" accept=".html" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) set("google_file", f.name.replace(/\s*\(\d+\)(?=\.html$)/i, "").toLowerCase()); }} />
            </label>
            {data.seo.google_file && <p className="text-xs"><a className="underline" href={`/${data.seo.google_file}`} target="_blank" rel="noreferrer">Check that the file opens</a></p>}
          </div>
        </div>
      </Section>
      <Section title="Bing Webmaster Tools" description="Optional. Paste the meta tag or the code.">
        <Input aria-label="Bing verification" value={v.bing_verification} onChange={(e) => set("bing_verification", e.target.value)} />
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
