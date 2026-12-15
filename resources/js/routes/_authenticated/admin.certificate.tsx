import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { CertificateView } from "@/components/site/CertificateView";
import { certq, saveCertificateDesign, type CertDesign } from "@/lib/certificate.functions";

export const Route = createFileRoute("/_authenticated/admin/certificate")({
  head: () => seoHead({ title: "Certificate design", description: "Customise the certificate students receive.", path: "/admin/certificate", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(certq.design()),
  component: Page,
});

function Page() {
  const { data } = useSuspenseQuery(certq.design());
  const qc = useQueryClient();
  const [d, setD] = useState<CertDesign>(data);
  useEffect(() => setD(data), [data]);
  const m = useMutation({ mutationFn: () => saveCertificateDesign(d), onSuccess: () => { toast.success("Saved — applies to all certificates, including ones already issued"); void qc.invalidateQueries({ queryKey: ["public", "certificate-design"] }); }, onError: (e: Error) => toast.error(e.message) });
  const f = (k: keyof CertDesign, label: string, ph = "") => <div className="space-y-1"><Label>{label}</Label><Input value={String(d[k] ?? "")} placeholder={ph} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></div>;
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Certificate design" description="Wording, colour, logo and signer. Changes apply to every certificate, including ones already issued." />
    <Section title="Preview" description=""><CertificateView d={d} name="Rahim Uddin" course="Landing Page Development Mastery Course" date="16 December 2026" code="HTM-DEMO-0001" /></Section>
    <Section title="Details" description="">
      <div className="grid gap-3 md:grid-cols-2">
        {f("org_name", "Organisation name")}{f("heading", "Heading")}{f("intro", "Line above the name")}{f("middle", "Line above the course")}
        {f("signer_name", "Signer name", "e.g. Md. Ariful")}{f("signer_title", "Signer title", "e.g. Founder, Hatmee IT Academy")}
        {f("logo_url", "Logo link (https://… or /path)")}{f("footer_note", "Footer note")}
        <div className="space-y-1"><Label>Accent colour</Label><Input type="color" value={d.accent} onChange={(e) => setD({ ...d, accent: e.target.value })} className="h-10 w-24 p-1" /></div>
      </div>
      <Button className="mt-4" disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
    </Section>
  </div>;
}
