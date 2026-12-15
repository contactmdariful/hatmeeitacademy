import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CreditCard, Loader2, Lock, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";
import { toast } from "sonner";
import { PublicLayout } from "@/components/site/PublicLayout";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { discountPct } from "@/components/site/cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { registerAccount, signInWithIdentifier } from "@/lib/auth.functions";
import { enrollFree, lq } from "@/lib/lms.functions";
import { payq } from "@/lib/payments.functions";
import { checkCoupon, cq2, startPurchase, type CouponCheck } from "@/lib/commerce.functions";
import { type SearchRaw } from "@/lib/search-params";
import { pq } from "@/lib/public.functions";
import { formatBdt } from "@/lib/format";
import { isFreeCourse } from "@/lib/lms-rules";
import bkashLogo from "@/assets/bkash-logo.webp";
import paystationLogo from "@/assets/paystation-logo.webp";
import { signUpSchema } from "@/lib/validation";
import { redirectOrNotFound } from "@/lib/seo";
import { track } from "@/components/site/Tracking";

export const Route = createFileRoute("/checkout/$slug")({
  validateSearch: (s: SearchRaw): { bundle?: boolean } => ({ bundle: s.bundle === true || s.bundle === "true" || s.bundle === "1" || s.bundle === 1 ? true : undefined }),
  loaderDeps: ({ search }) => ({ bundle: !!search.bundle }),
  loader: async ({ context, params, deps }) => {
    // Warm payment-method availability while the course loads, so the
    // "Payment method" section renders instantly instead of after a second request.
    context.queryClient.prefetchQuery(payq.gateways());
    if (deps.bundle) {
      const b = await context.queryClient.ensureQueryData(cq2.bundle(params.slug));
      if (!b) throw notFound();
      return { title: b.title };
    }
    const c = await context.queryClient.ensureQueryData(pq.course(params.slug));
    if (!c) return redirectOrNotFound(`/checkout/${params.slug}`);
    return c;
  },
  head: ({ loaderData: c }) => ({
    meta: [
      { title: c ? `Checkout — ${c.title} | Hatmee IT Academy` : "Checkout | Hatmee IT Academy" },
      { name: "description", content: "Complete your enrollment securely with bKash, Nagad, Rocket or card." },
      { property: "og:title", content: "Checkout | Hatmee IT Academy" },
      { property: "og:description", content: "Complete your enrollment securely." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="course" />,
  component: CheckoutPage,
});

type Gateway = "bkash" | "paystation";

/** What the checkout sells: a course, or a bundle shaped like one. */
type Item = { id: string; slug: string; title: string; cover_url: string | null; price: number | string; sale_price: number | string | null; offer_label?: string | null; line: string; kind: "course" | "bundle"; ownsAll?: boolean };

function CheckoutPage() {
  const { slug } = Route.useParams();
  const { bundle } = Route.useSearch();
  return bundle ? <BundleCheckout slug={slug} /> : <CourseCheckout slug={slug} />;
}

function CourseCheckout({ slug }: { slug: string }) {
  const { data: c } = useSuspenseQuery(pq.course(slug));
  if (!c) return null;
  return <CheckoutView c={{ ...c, kind: "course", line: `${c.delivery} · ${c.duration_text || "Self-paced"} · ${c.access_days ? `${c.access_days} days access` : "Lifetime access"}` }} />;
}

function BundleCheckout({ slug }: { slug: string }) {
  const { data: b } = useSuspenseQuery(cq2.bundle(slug));
  if (!b) return null;
  const owned = b.owned_course_ids ?? [];
  return <CheckoutView c={{ id: b.id, slug: b.slug, title: b.title, cover_url: b.cover_url, price: b.price, sale_price: b.sale_price, offer_label: null, kind: "bundle",
    line: `${b.courses.length} courses · ${b.access_days ? `${b.access_days} days access` : "Lifetime access"}`, ownsAll: owned.length > 0 && owned.length >= b.courses.length }} />;
}

function CheckoutView({ c }: { c: Item }) {
  const { session, ready } = useSession();
  const gw = useQuery(payq.gateways());
  const access = useQuery({ ...lq.access(c.id), enabled: !!session && c.kind === "course" });
  const enrolled = c.kind === "course" ? !!access.data?.enrolled : !!c.ownsAll;
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<CouponCheck | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setCouponBusy(true);
    try {
      const r = await checkCoupon({ code: couponCode.trim(), ...(c.kind === "bundle" ? { bundleId: c.id } : { courseId: c.id }) });
      setCoupon(r); toast.success(`Coupon applied: ${r.label}`);
    } catch (e) { setCoupon(null); toast.error((e as Error).message); } finally { setCouponBusy(false); }
  }
  const qc = useQueryClient();
  const nav = useNavigate();
  const register = useServerFn(registerAccount);
  const signIn = useServerFn(signInWithIdentifier);
  const enroll = useServerFn(enrollFree);

  const [mode, setMode] = useState<"new" | "existing">("new");
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "", identifier: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [gateway, setGateway] = useState<Gateway | "">("");
  const [busy, setBusy] = useState<string | null>(null);
  // Checkout view → InitiateCheckout (once per course per mount).
  useEffect(() => {
    track("InitiateCheckout", { content_ids: [c.id], content_name: c.title, value: Number(c.sale_price ?? c.price), currency: "BDT" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  const free = c.kind === "course" && isFreeCourse(c.price, c.sale_price);
  const listTotal = Number(c.sale_price ?? c.price);
  const total = coupon ? coupon.final : listTotal;
  const pct = discountPct(Number(c.price), c.sale_price == null ? null : Number(c.sale_price));
  const methods = [
    gw.data?.bkash ? { id: "bkash" as const, title: "bKash", text: "Pay instantly with your bKash account", logo: bkashLogo } : null,
    gw.data?.paystation ? { id: "paystation" as const, title: "Card, Nagad, Rocket & more", text: "Visa, Mastercard, Nagad, Rocket via PayStation", logo: paystationLogo } : null,
  ].filter(Boolean) as { id: Gateway; title: string; text: string; logo: string }[];
  const noGateway = !free && gw.isSuccess && methods.length === 0;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  /** Makes sure the visitor has a session: creates the account or signs in. */
  async function ensureAccount(): Promise<boolean> {
    if (session) return true;
    if (mode === "new") {
      const parsed = signUpSchema.safeParse(f);
      if (!parsed.success) {
        setErrs(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
        return false;
      }
      setBusy("Creating your account…");
      const r = await register({ data: parsed.data });
      if (!r.ok) { toast.error(r.error); if (/email/i.test(r.error)) setMode("existing"); return false; }
      track("CompleteRegistration", { content_name: "checkout_signup" });
      const s = await signIn({ data: { identifier: parsed.data.email, password: parsed.data.password } });
      if (!s.ok) { toast.error(s.error); return false; }
      if (s.accessType !== "student") { toast.error("Only Student accounts can enroll."); return false; }
      await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
      return true;
    }
    if (f.identifier.trim().length < 3 || !f.password) { setErrs({ identifier: "Enter your email or phone", password: "Enter your password" }); return false; }
    setBusy("Signing you in…");
    const s = await signIn({ data: { identifier: f.identifier, password: f.password } });
    if (!s.ok) { toast.error(s.error); return false; }
    if (s.accessType !== "student") { toast.error("Mentors should use the main sign-in page to access their dashboard."); return false; }
    await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
    return true;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!c) return;
    setErrs({});
    if (!free && total > 0 && !gateway) return void toast.error("Select a payment method.");
    try {
      if (!(await ensureAccount())) return;
      if (free) {
        setBusy("Enrolling…");
        await enroll({ data: { courseId: c.id } });
        qc.invalidateQueries({ queryKey: ["me"] });
        nav({ to: "/payment/success", search: { course: c.slug } });
        return;
      }
      setBusy(total > 0 ? "Opening secure payment…" : "Enrolling…");
      const r = await startPurchase({ ...(c.kind === "bundle" ? { bundleId: c.id } : { courseId: c.id }), gateway: (gateway || "bkash") as Gateway, ...(coupon ? { couponCode: coupon.code } : {}) });
      if (r.free || !r.url) {
        qc.invalidateQueries({ queryKey: ["me"] });
        nav(c.kind === "course" ? { to: "/payment/success", search: { course: c.slug } } : { to: "/dashboard" });
        return;
      }
      // Pay-now intent → Lead. Purchase fires only after the gateway verifies the payment.
      track("Lead", { content_name: c.title, value: total, currency: "BDT" });
      window.location.href = r.url;
    } catch (err) {
      toast.error((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy((b) => (b === "Opening secure payment…" ? b : null));
    }
  }

  const err = (k: string) => errs[k] && <p className="text-xs text-destructive">{errs[k]}</p>;

  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 pb-3 pt-4 sm:pb-5 sm:pt-6 lg:pb-6 lg:pt-8">
        <h1 className="text-xl font-bold sm:text-3xl">Complete your enrollment</h1>
        <span className="hidden shrink-0 items-center gap-2 text-xs text-muted-foreground lg:flex"><ShieldCheck className="h-4 w-4 text-primary" />Secure checkout</span>
      </div>

      <form onSubmit={submit} noValidate className="checkout-form mx-4 mb-6 grid max-w-6xl overflow-hidden rounded-lg border border-border bg-card lg:mx-auto lg:mb-12 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent lg:px-4">
        <div className="min-w-0 lg:overflow-hidden lg:rounded-lg lg:border lg:border-border lg:bg-card">
          {enrolled && (
            <div className="border-b border-primary/40 bg-primary-soft p-4 text-sm lg:rounded-lg lg:border">
              {c.kind === "course" ? <>You already have this course. <Link to="/learn/$slug" params={{ slug: c.slug }} className="font-semibold text-primary underline">Continue learning</Link></> : <>You already have every course in this bundle. <Link to="/dashboard" className="font-semibold text-primary underline">Go to my courses</Link></>}
            </div>
          )}

          {/* Account */}
          <section className="p-4 sm:p-5 lg:p-6">
            <h2 className="flex items-center gap-2.5 text-base font-bold sm:text-lg"><UserRound className="hidden h-5 w-5 text-primary lg:block" />Your information</h2>
            {!ready ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p> : session ? (
              <p className="mt-3 flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary" />Signed in as <span className="font-semibold">{session.user.email}</span></p>
            ) : (
              <>
                <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm lg:mt-5">
                  {(["new", "existing"] as const).map((m) => (
                    <Button key={m} type="button" variant="ghost" aria-pressed={mode === m} onClick={() => setMode(m)} className={`h-9 min-w-0 px-2 text-xs sm:text-sm ${mode === m ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
                      {m === "new" ? "New student" : "I have an account"}
                    </Button>
                  ))}
                </div>
                {mode === "new" ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:mt-5 lg:gap-4">
                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-1"><Label htmlFor="fullName">Full name</Label><Input className="h-11 text-base md:text-sm" id="fullName" value={f.fullName} onChange={set("fullName")} autoComplete="name" />{err("fullName")}</div>
                    <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input className="h-11 text-base md:text-sm" id="email" type="email" value={f.email} onChange={set("email")} autoComplete="email" />{err("email")}</div>
                    <div className="space-y-1.5"><Label htmlFor="phone">Mobile number</Label><Input className="h-11 text-base md:text-sm" id="phone" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" value={f.phone} onChange={set("phone")} autoComplete="tel" />{err("phone")}</div>
                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-1"><Label htmlFor="password">Create a password</Label><Input className="h-11 text-base md:text-sm" id="password" type="password" value={f.password} onChange={set("password")} autoComplete="new-password" placeholder="At least 8 characters" />{err("password")}
</div>
                  </div>
                ) : (
                  <div className="mt-3 grid gap-3 lg:mt-5 lg:grid-cols-2 lg:gap-4">
                    <div className="space-y-1.5"><Label htmlFor="identifier">Email or mobile number</Label><Input className="h-11 text-base md:text-sm" id="identifier" value={f.identifier} onChange={set("identifier")} autoComplete="username" />{err("identifier")}</div>
                    <div className="space-y-1.5"><Label htmlFor="pw2">Password</Label><Input className="h-11 text-base md:text-sm" id="pw2" type="password" value={f.password} onChange={set("password")} autoComplete="current-password" />{err("password")}
                      <Link to="/forgot-password" className="text-xs text-primary">Forgot password?</Link></div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Payment method */}
          {!free && total > 0 && (
            <section className="border-t border-border p-4 sm:p-5 lg:p-6">
              <h2 className="flex items-center gap-2.5 text-base font-bold sm:text-lg"><CreditCard className="hidden h-5 w-5 text-primary lg:block" />Payment method</h2>
              {gw.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading payment options…</p>}
              {noGateway && (
                <div className="mt-3 rounded-lg border border-dashed border-primary/50 bg-primary-soft p-3 text-sm">
                  Online payment is unavailable. <Link to="/contact" className="font-semibold text-primary underline">Contact us to enroll</Link>.
                </div>
              )}
              <div className="mt-3 grid gap-2 lg:mt-4 lg:gap-3">
                {methods.map((m) => (
                  <label key={m.id} className={`grid grid-cols-[auto_auto_minmax(0,1fr)] cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors ${gateway === m.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-primary/50"}`}>
                    <input type="radio" name="gateway" value={m.id} checked={gateway === m.id} onChange={() => setGateway(m.id)} className="h-4 w-4 shrink-0 accent-primary" />
                    <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md bg-foreground p-1.5"><img src={m.logo} alt={m.title} className="h-full w-full object-contain" /></span>
                    <span className="min-w-0"><span className="block text-sm font-semibold">{m.title}</span><span className="hidden text-xs text-muted-foreground sm:block">{m.text}</span></span>
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Summary */}
        <aside className="min-w-0 border-t border-border lg:sticky lg:top-24 lg:self-start lg:border-t-0">
          <div className="overflow-hidden lg:rounded-lg lg:border lg:border-border lg:bg-card lg:shadow-glow">
            <div className="px-4 pt-4 sm:px-5 lg:p-5">
              <h2 className="mb-3 flex items-center gap-2.5 text-base font-bold sm:text-lg lg:mb-5"><ShoppingBag className="hidden h-5 w-5 text-primary lg:block" />Order summary</h2>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 lg:border-b lg:border-border lg:pb-5">
              {c.cover_url && <img src={c.cover_url} alt="" width={80} height={48} className="h-12 w-20 shrink-0 rounded-md object-cover lg:h-16 lg:w-24" />}
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug">{c.title}</p>
                <p className="mt-1 text-xs capitalize text-muted-foreground">{c.line}</p>
              </div>
            </div>
              </div>
            <dl className="space-y-2 p-4 text-sm sm:p-5">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{c.kind === "bundle" ? "Bundle price" : "Course price"}</dt><dd>{free ? "Free" : formatBdt(c.price)}</dd></div>
              {pct > 0 && <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-primary"><dt>Discount{c.offer_label ? ` (${c.offer_label})` : ""}</dt><dd>-{formatBdt(Number(c.price) - listTotal)}</dd></div>}
              {coupon && <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-primary"><dt>Coupon {coupon.code} ({coupon.label}) <button type="button" className="ml-1 text-xs text-muted-foreground underline" onClick={() => { setCoupon(null); setCouponCode(""); }}>Remove</button></dt><dd>-{formatBdt(coupon.discount)}</dd></div>}
              {!free && !coupon && (couponOpen ? (
                <div className="flex gap-2 pt-1">
                  <Input aria-label="Coupon code" placeholder="Coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyCoupon(); } }} className="h-10 font-mono uppercase" />
                  <Button type="button" variant="outline" className="h-10" disabled={couponBusy || !couponCode.trim()} onClick={() => void applyCoupon()}>{couponBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}</Button>
                </div>
              ) : <button type="button" onClick={() => setCouponOpen(true)} className="text-xs font-medium text-primary underline">Have a coupon code?</button>)}
              <div className="flex justify-between border-t border-border pt-3 text-base font-bold lg:pt-4 lg:text-xl"><dt>Total</dt><dd className="text-primary">{free ? "Free" : formatBdt(total)}</dd></div>
            </dl>
            <div className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5">
              <Button type="submit" size="lg" className="h-auto min-h-12 w-full whitespace-normal px-3 py-3 text-sm leading-snug" disabled={!!busy || (noGateway && total > 0) || enrolled}>
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" />{busy}</> : free || total <= 0 ? "Complete free enrollment" : "Pay & complete enrollment"}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />{free ? "No payment required" : "Secure payment · Access after confirmation"}</p>
              <p className="text-center text-xs text-muted-foreground"><ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-primary" />By continuing you agree to our <Link to="/$slug" params={{ slug: "terms" }} className="underline">Terms</Link> and <Link to="/$slug" params={{ slug: "refund-policy" }} className="underline">Refund Policy</Link>.</p>
            </div>
          </div>
        </aside>
      </form>
    </PublicLayout>
  );
}
