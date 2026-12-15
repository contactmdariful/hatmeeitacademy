import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { saveVideoSettings, sq } from "@/lib/study.functions";

export const Route = createFileRoute("/_authenticated/admin/video-hosting")({
  head: () => seoHead({ title: "Video hosting", description: "Where lesson videos are streamed from and how they're protected.", path: "/admin/video-hosting", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(sq.video()),
  component: Page,
});

const LABEL: Record<string, string> = { youtube: "YouTube (Hatmee player)", bunny: "Bunny Stream", vdocipher: "VdoCipher (DRM)", iframe: "Vimeo / other", file: "Video file", unknown: "Unrecognised link" };

function Page() {
  const { data } = useSuspenseQuery(sq.video());
  const qc = useQueryClient();
  const [lib, setLib] = useState(data.bunny_library_id);
  const [bunnyKey, setBunnyKey] = useState("");
  const [vdo, setVdo] = useState("");
  useEffect(() => setLib(data.bunny_library_id), [data.bunny_library_id]);
  const m = useMutation({
    mutationFn: (d: Parameters<typeof saveVideoSettings>[0]) => saveVideoSettings(d),
    onSuccess: () => { toast.success("Saved"); setBunnyKey(""); setVdo(""); void qc.invalidateQueries({ queryKey: ["admin", "video-settings"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Video hosting" description="Lessons play in Hatmee's own player. Choose per lesson where the video lives just by pasting its link in the curriculum editor." />
    <Section title="Lessons by video source">
      <div className="flex flex-wrap gap-2 text-sm">{Object.entries(data.usage).map(([k, n]) => <span key={k} className="rounded-full border border-border px-3 py-1">{LABEL[k] ?? k}: <b>{n}</b></span>)}{!Object.keys(data.usage).length && <span className="text-muted-foreground">No lesson videos yet.</span>}</div>
    </Section>
    <Section title="YouTube (current)" description="Use unlisted YouTube videos. Students see only the Hatmee player: no YouTube logo, title, links, suggestions or right-click, with their name and phone moving across the video.">
      <p className="flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Honest limit: a determined person can still screen-record or find the YouTube link with developer tools. For real protection move important courses to Bunny Stream or VdoCipher below — no code change needed.</p>
      <p className="text-sm">Lesson link examples: <code className="rounded bg-muted px-1">https://youtu.be/VIDEO_ID</code></p>
    </Section>
    <Section title="Bunny Stream (optional)" description="Cheap, fast streaming with signed links that expire, so copied links stop working. Lesson link: bunny:VIDEO_ID (or the Bunny embed link).">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate({ bunny_library_id: lib, ...(bunnyKey ? { bunny_token_key: bunnyKey } : {}) }); }}>
        <div className="space-y-1"><Label htmlFor="bn-lib">Video library ID</Label><Input id="bn-lib" inputMode="numeric" value={lib} onChange={(e) => setLib(e.target.value.replace(/\D/g, ""))} placeholder="e.g. 123456" /></div>
        <div className="space-y-1"><Label htmlFor="bn-key">Token authentication key {data.bunny_token_key_set && <CheckCircle2 className="inline h-3.5 w-3.5 text-success" />}</Label><Input id="bn-key" type="password" autoComplete="off" value={bunnyKey} onChange={(e) => setBunnyKey(e.target.value)} placeholder={data.bunny_token_key_set ? "Saved — type to replace" : "From Bunny → Security"} /></div>
        <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Save Bunny settings</Button>{data.bunny_token_key_set && <Button type="button" variant="ghost" onClick={() => m.mutate({ bunny_library_id: lib, bunny_token_key: "" })}>Remove key</Button>}</div>
      </form>
    </Section>
    <Section title="VdoCipher (optional, strongest)" description="Hollywood-grade DRM: videos can't be downloaded, and screen recordings show the student's name and phone. Lesson link: vdocipher:VIDEO_ID.">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (vdo) m.mutate({ bunny_library_id: lib, vdocipher_api_secret: vdo }); }}>
        <div className="space-y-1 sm:col-span-2"><Label htmlFor="vdo">API secret key {data.vdocipher_set && <CheckCircle2 className="inline h-3.5 w-3.5 text-success" />}</Label><Input id="vdo" type="password" autoComplete="off" value={vdo} onChange={(e) => setVdo(e.target.value)} placeholder={data.vdocipher_set ? "Saved — type to replace" : "From VdoCipher → Config → API keys"} /></div>
        <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={m.isPending || !vdo}>Save VdoCipher key</Button>{data.vdocipher_set && <Button type="button" variant="ghost" onClick={() => m.mutate({ bunny_library_id: lib, vdocipher_api_secret: "" })}>Remove key</Button>}</div>
      </form>
    </Section>
  </div>;
}
