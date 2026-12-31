import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { enrollFree, lq } from "@/lib/lms.functions";
import { payq, startCheckout } from "@/lib/payments.functions";
import { isFreeCourse } from "@/lib/lms-rules";
import { track } from "@/components/site/Tracking";
import { EnrollClosed } from "@/components/site/EnrollClosed";

export function EnrollBox({ course }: { course: { id: string; slug: string; price: number; sale_price: number | null; enrollment_closed?: boolean; enrollment_closed_note?: string | null } }) {
  const { session, ready } = useSession();
  const free = isFreeCourse(course.price, course.sale_price);
  const access = useQuery({ ...lq.access(course.id), enabled: !!session });
  const qc = useQueryClient();
  const nav = useNavigate();
  const enroll = useServerFn(enrollFree);
  const m = useMutation({
    mutationFn: () => enroll({ data: { courseId: course.id } }),
    onSuccess: (r) => {
      qc.setQueryData(lq.access(course.id).queryKey, r as any);
      qc.invalidateQueries({ queryKey: ["me", "courses"] });
      qc.invalidateQueries({ queryKey: ["me", "player", course.slug] });
      toast.success("You're enrolled!");
      nav({ to: "/learn/$slug", params: { slug: course.slug } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (session && access.data?.enrolled)
    return <Button asChild className="w-full" size="lg"><Link to="/learn/$slug" params={{ slug: course.slug }}>শেখা চালিয়ে যান</Link></Button>;
  if (session && access.data?.enrollment?.status === "revoked")
    return <Button className="w-full" size="lg" disabled>অ্যাক্সেস বন্ধ আছে — সাপোর্টে যোগাযোগ করুন</Button>;
  void ready; void m; void PayButtons;
  if (course.enrollment_closed) return <EnrollClosed note={course.enrollment_closed_note} />;
  return (
    <Button asChild className="cta-pulse w-full" size="lg">
      <Link to="/checkout/$slug" params={{ slug: course.slug }} onClick={() => track("AddToCart", { content_ids: [course.id], content_type: "product", value: Number(course.sale_price ?? course.price), currency: "BDT" })}>{free ? "ফ্রি এনরোল করুন" : "এখনই এনরোল করুন"}</Link>
    </Button>
  );
}

function PayButtons({ courseId }: { courseId: string }) {
  const gw = useQuery(payq.gateways());
  const start = useServerFn(startCheckout);
  const m = useMutation({
    mutationFn: (gateway: "bkash" | "paystation") => start({ data: { courseId, gateway } }),
    onSuccess: (r) => { window.location.href = r.url; },
    onError: (e: Error) => toast.error(e.message),
  });
  const none = gw.data && !gw.data.bkash && !gw.data.paystation;
  if (none)
    return (
      <div className="space-y-2">
        <Button className="w-full" size="lg" disabled>Online payment opens soon</Button>
        <p className="text-center text-xs text-muted-foreground">Contact us to enroll now — our team can give you access.</p>
      </div>
    );
  return (
    <div className="space-y-2">
      {gw.data?.bkash && <Button className="w-full" size="lg" disabled={m.isPending} onClick={() => m.mutate("bkash")}>{m.isPending && m.variables === "bkash" ? "Opening bKash…" : "Pay with bKash"}</Button>}
      {gw.data?.paystation && <Button className="w-full" size="lg" variant="outline" disabled={m.isPending} onClick={() => m.mutate("paystation")}>{m.isPending && m.variables === "paystation" ? "Opening…" : "Card, Nagad, Rocket & more"}</Button>}
      <p className="text-center text-xs text-muted-foreground">Access starts automatically after payment is confirmed.</p>
    </div>
  );
}
