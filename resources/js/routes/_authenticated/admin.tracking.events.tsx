import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/tracking/events")({
  head: () => seoHead({ title: "Events & diagnostics", description: "Tracking event mapping, deduplication and delivery log.", path: "/admin/tracking/events", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cq.trackingAdmin()),
  component: EventsPage,
});

const MAP = [
  ["Page view", "PageView", "page_view", "Pageview", "Browser"],
  ["Course viewed", "ViewContent", "view_item", "ViewContent", "Browser"],
  ["Checkout started", "InitiateCheckout", "begin_checkout", "InitiateCheckout", "Browser"],
  ["Sign-up", "CompleteRegistration", "sign_up", "CompleteRegistration", "Browser"],
  ["Verified purchase", "Purchase", "purchase", "CompletePayment", "Browser + server"],
];

function EventsPage() {
  const { data } = useSuspenseQuery(cq.trackingAdmin());
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Events & diagnostics" description="How site actions map to each platform, and every server event the site has sent." />
    <Section title="Event mapping" description="Purchase fires only after the payment gateway confirms the payment on the server. Browser and server copies share one event ID (order-based), so platforms count each purchase once; the server never sends the same order twice.">
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Action</th><th className="p-2">Meta</th><th className="p-2">Google</th><th className="p-2">TikTok</th><th className="p-2">Sent from</th></tr></thead>
        <tbody>{MAP.map((r) => <tr key={r[0]} className="border-t border-border">{r.map((c, i) => <td key={i} className={`p-2 ${i ? "font-mono text-xs" : "font-medium"}`}>{c}</td>)}</tr>)}</tbody></table></div>
    </Section>
    <Section title="Server tokens"><div className="flex flex-wrap gap-1.5">{Object.entries(data.tokens).map(([k, on]) => <Badge key={k} variant="outline" className={on ? "text-success" : "text-muted-foreground"}>{k}: {on ? "set" : "missing"}</Badge>)}</div></Section>
    <Section title="Server delivery log">
      {!data.events.length ? <p className="text-sm text-muted-foreground">No server events yet. They appear after the first verified purchase.</p> :
        <ul className="divide-y divide-border text-sm">{data.events.map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
          <span>{e.event_name} → {e.destination} <span className="font-mono text-xs text-muted-foreground">{e.event_id}</span></span>
          <span><Badge variant={e.status === "sent" ? "default" : e.status === "failed" ? "destructive" : "secondary"}>{e.status}</Badge> <span className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString("en-GB")}</span></span>
          {e.detail && <p className="w-full text-xs text-muted-foreground">{e.detail}</p>}
        </li>)}</ul>}
    </Section>
  </div>;
}
