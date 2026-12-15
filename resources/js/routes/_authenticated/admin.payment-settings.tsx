import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { seoHead } from "@/lib/seo";
import { integrationsQuery, providerDetailsQuery } from "@/lib/integrations.functions";
import { ProviderPanel, Section, SettingsHeader } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/payment-settings")({
  head: () => seoHead({ title: "Payment settings", description: "bKash and PayStation configuration and diagnostics.", path: "/admin/payment-settings", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(integrationsQuery()), context.queryClient.ensureQueryData(providerDetailsQuery())]),
  component: PaymentSettings,
});

function Gateway({ g }: { g: "bkash" | "paystation" }) {
  const { data: d } = useSuspenseQuery(providerDetailsQuery());
  const rows = d.attempts.filter((a) => a.gateway === g).slice(0, 10);
  const env = g === "bkash" ? d.bkashEnv : d.paystationEnv;
  return <div className="space-y-4">
    <ProviderPanel k={g} title={g === "bkash" ? "bKash Merchant PGW (Tokenized Checkout)" : "PayStation"}
      note={g === "bkash" ? "Run test requests a bKash token. No money moves." : "Run test asks PayStation to create an unpaid ৳10 test link. Nobody pays it, so no money moves."} />
    <Section title={`${g === "bkash" ? "bKash" : "PayStation"} verification & diagnostics`} description="A payment is marked paid only after the server re-checks it with the gateway. The return redirect alone never confirms a payment, and repeated callbacks are processed once.">
      <dl className="grid gap-2 text-sm sm:grid-cols-[180px_1fr]">
        <dt className="text-muted-foreground">Environment</dt><dd><Badge variant="outline">{env}</Badge> <span className="text-xs text-muted-foreground">set by {g === "bkash" ? "BKASH_BASE_URL" : "PAYSTATION_BASE_URL"}</span></dd>
        <dt className="text-muted-foreground">Callback URL</dt><dd className="break-all font-mono text-xs">{d.callbacks[g]}</dd>
      </dl>
      {!rows.length ? <p className="text-sm text-muted-foreground">No payment attempts yet.</p> : <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">When</th><th className="p-2">Invoice</th><th className="p-2">Amount</th><th className="p-2">Status</th><th className="p-2">Verified</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-border"><td className="p-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-GB")}</td><td className="p-2 font-mono text-xs">{r.invoice_number}</td><td className="p-2">৳{Number(r.amount).toLocaleString("en-BD")}</td><td className="p-2"><Badge variant={r.status === "success" ? "default" : r.status === "pending" ? "secondary" : "destructive"}>{r.status}</Badge></td><td className="p-2 text-xs">{r.verified_at ? new Date(r.verified_at).toLocaleString("en-GB") : "—"}</td></tr>)}</tbody>
      </table></div>}
    </Section>
  </div>;
}

function PaymentSettings() {
  return <div className="mx-auto max-w-5xl space-y-6">
    <SettingsHeader title="Payment settings" description="Each gateway is configured and diagnosed separately. Update credentials anytime below; they are encrypted and never shown again." />
    <div className="flex justify-end"><Button asChild variant="outline" size="sm"><Link to="/admin/payments">All orders & transactions</Link></Button></div>
    <Gateway g="bkash" />
    <Gateway g="paystation" />
  </div>;
}
