import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { payq, startCheckout } from "@/lib/payments.functions";
import { mq } from "@/lib/membership.functions";

export function PlanBuyBox({ plan }: { plan: { id: string; slug: string; price: number } }) {
  const { session, ready } = useSession();
  const mine = useQuery({ ...mq.myMemberships(), enabled: !!session });
  const gw = useQuery(payq.gateways());
  const start = useServerFn(startCheckout);
  const m = useMutation({
    mutationFn: (gateway: "bkash" | "paystation") => start({ data: { planId: plan.id, gateway } }),
    onSuccess: (r) => { window.location.href = r.url; },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!ready) return <Button className="w-full" size="lg" disabled>Loading…</Button>;
  if (!session)
    return <Button asChild className="w-full" size="lg"><Link to="/login" search={{ redirect: `/membership/${plan.slug}` }}>Sign in to subscribe</Link></Button>;
  const current = mine.data?.find((x: any) => x.plan?.id === plan.id && x.active);
  const none = gw.data && !gw.data.bkash && !gw.data.paystation;
  return (
    <div className="space-y-2">
      {current && <p className="rounded-md bg-primary-soft p-3 text-sm">You're a member until <b>{new Date(current.expires_at).toLocaleDateString()}</b>. Paying again adds another period.</p>}
      {none ? (
        <>
          <Button className="w-full" size="lg" disabled>Online payment opens soon</Button>
          <p className="text-center text-xs text-muted-foreground">Contact us to subscribe now — our team can activate your plan.</p>
        </>
      ) : (
        <>
          {gw.data?.bkash && <Button className="w-full" size="lg" disabled={m.isPending} onClick={() => m.mutate("bkash")}>{current ? "Renew with bKash" : "Pay with bKash"}</Button>}
          {gw.data?.paystation && <Button className="w-full" size="lg" variant="outline" disabled={m.isPending} onClick={() => m.mutate("paystation")}>Card, Nagad, Rocket & more</Button>}
          <p className="text-center text-xs text-muted-foreground">Your membership starts as soon as payment is confirmed.</p>
        </>
      )}
      {current && <Button asChild variant="ghost" className="w-full"><Link to="/support">Open support</Link></Button>}
    </div>
  );
}
