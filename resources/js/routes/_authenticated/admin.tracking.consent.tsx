import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { seoHead } from "@/lib/seo";
import { cq, saveTracking } from "@/lib/comms.functions";
import { Section, SettingsHeader, parseZod } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/tracking/consent")({
  head: () => seoHead({ title: "Consent & privacy", description: "Consent-aware tracking controls.", path: "/admin/tracking/consent", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cq.tracking()),
  component: ConsentPage,
});

function ConsentPage() {
  const { data: c } = useSuspenseQuery(cq.tracking());
  const [v, setV] = useState({ enabled: c.enabled, require_consent: c.require_consent });
  const qc = useQueryClient(); const save = useServerFn(saveTracking);
  const m = useMutation({
    mutationFn: () => save({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["public", "tracking"] }); toast.success("Consent settings saved"); },
    onError: (e: Error) => toast.error(parseZod(e.message)),
  });
  return <div className="mx-auto max-w-3xl space-y-5">
    <SettingsHeader title="Consent & privacy" description="Controls whether tracking runs at all and whether visitors must accept it first." />
    <Section title="Tracking behaviour">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <div className="flex items-center gap-2"><Switch id="en" checked={v.enabled} onCheckedChange={(x) => setV({ ...v, enabled: x })} /><Label htmlFor="en">Tracking on (all platforms)</Label></div>
        <div className="flex items-center gap-2"><Switch id="rc" checked={v.require_consent} onCheckedChange={(x) => setV({ ...v, require_consent: x })} /><Label htmlFor="rc">Ask visitors for cookie consent before any pixel loads</Label></div>
        <p className="text-xs text-muted-foreground">If a visitor declines, no browser pixels load. Visitors can change their choice any time from Cookie preferences in the footer.</p>
        <Button type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save changes"}</Button>
      </form>
    </Section>
  </div>;
}
