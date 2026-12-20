import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery } from "@/lib/integrations.functions";
import { Section, SettingsHeader, TagIdForm } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/tracking/clarity")({
  head: () => seoHead({ title: "Clarity tracking", description: "Microsoft Clarity heatmaps and session recordings.", path: "/admin/tracking/clarity", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(cq.tracking()), context.queryClient.ensureQueryData(integrationsQuery())]),
  component: ClarityPage,
});

function ClarityPage() {
  const { data: c } = useSuspenseQuery(cq.tracking());
  const id = (c as { clarity_id?: string | null }).clarity_id;
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Microsoft Clarity" description="Free heatmaps and session recordings: see where visitors click, scroll and get stuck." />
    <TagIdForm title="Clarity Project ID" description="Paste only the Project ID — no code needed. The site adds Clarity to every public page automatically." fields={[{ key: "clarity_id", label: "Clarity Project ID", placeholder: "abcd1234ef" }]} />
    <Section title="Status">
      <p className="text-sm">{id ? (c.enabled ? "✅ Clarity is ON for all public pages." : "⚠️ Project ID saved, but site-wide tracking is OFF. Turn it on in Consent & privacy.") : "Not set up yet. Add your Project ID above."}</p>
      <p className="text-xs text-muted-foreground">Clarity loads only after the visitor allows Analytics cookies (where consent is required). Admin and staff accounts and all /admin pages are never recorded. Form inputs are masked by Clarity by default.</p>
    </Section>
    <Section title="How to get the Project ID">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Go to clarity.microsoft.com and sign in (free).</li>
        <li>Add a new project with the website hatmeeitacademy.com.</li>
        <li>Open Settings → Overview. Copy the Project ID (about 10 letters and numbers).</li>
        <li>Paste it above and press Save. Data appears in Clarity within a few minutes of real visits.</li>
      </ol>
    </Section>
  </div>;
}
