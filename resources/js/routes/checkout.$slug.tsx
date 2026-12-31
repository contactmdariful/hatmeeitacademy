import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Check, CheckCircle2, CreditCard, KeyRound, Loader2, Lock, Mail, Phone, UserRound, type LucideIcon } from "lucide-react";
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
import { track, identifyVisitor } from "@/components/site/Tracking";
import { EnrollClosed } from "@/components/site/EnrollClosed";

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
type Item = { id: string; slug: string; title: string; cover_url: string | null; price: number | string; sale_price: number | string | null; offer_label?: string | null; line: string; kind: "course" | "bundle"; ownsAll?: boolean; guarantee?: string; closed?: boolean; closedNote?: string | null };

function CheckoutPage() {
  const { slug } = Route.useParams();
  const { bundle } = Route.useSearch();
  return bundle ? <BundleCheckout slug={slug} /> : <CourseCheckout slug={slug} />;
}

function CourseCheckout({ slug }: { slug: string }) {
  const { data: c } = useSuspenseQuery(pq.course(slug));
  if (!c) return null;
  const design = (c as { page_sections?: { sections?: { type: string; enabled: boolean; title: string }[] } | null }).page_sections;
  const guarantee = design?.sections?.find((x) => x.enabled && x.type === "guarantee")?.title;
  return <CheckoutView c={{ ...c, kind: "course", guarantee, closed: !!(c as any).enrollment_closed, closedNote: (c as any).enrollment_closed_note, line: `${c.delivery} · ${c.duration_text || "Self-paced"} · ${c.access_days ? `${c.access_days} days access` : "Lifetime access"}` }} />;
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
  // Tell the ad pixel who is checking out as soon as the details look valid (hashed in the browser), so later events match better.
  useEffect(() => {
    if (mode !== "new") return;
    const t = setTimeout(() => { void identifyVisitor({ email: f.email, phone: f.phone, name: f.fullName }); }, 700);
    return () => clearTimeout(t);
  }, [mode, f.email, f.phone, f.fullName]);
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
    gw.data?.bkash ? { id: "bkash" as const, title: "bKash", short: "bKash", hint: "Instant payment", text: "Pay instantly with your bKash account", logo: bkashLogo } : null,
    gw.data?.paystation ? { id: "paystation" as const, title: "Card, Nagad, Rocket & more", short: "Nagad & Card", hint: "Rocket, Visa", text: "Visa, Mastercard, Nagad, Rocket via PayStation", logo: paystationLogo } : null,
  ].filter(Boolean) as { id: Gateway; title: string; short: string; hint: string; text: string; logo: string }[];
  // bKash is pre-selected (or the only available method); the student can still switch.
  const defaultGateway = methods[0]?.id;
  useEffect(() => {
    if (defaultGateway) setGateway((g) => g || defaultGateway);
  }, [defaultGateway]);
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
      if (!r.ok) { toast.error(r.error || "Could not create your account. Please try again."); if (/email/i.test(r.error)) setMode("existing"); return false; }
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
      track("AddPaymentInfo", { content_ids: [c.id], content_name: c.title, value: total, currency: "BDT", payment_method: gateway || "bkash" });
      track("Lead", { content_name: c.title, value: total, currency: "BDT" });
      window.location.href = r.url;
    } catch (err) {
      toast.error((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy((b) => (b === "Opening secure payment…" ? b : null));
    }
  }

  const err = (k: string) => errs[k] && <p className="text-xs text-destructive">{errs[k]}</p>;
  const field = (id: string, label: string, I: LucideIcon, key: keyof typeof f, props: React.ComponentProps<typeof Input>) => (
    <div className="space-y-1 sm:space-y-1.5">
      <Label htmlFor={id} className="max-sm:text-xs">{label}</Label>
      <div className="relative">
        <I aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-[18px] w-[18px] -translate-y-1/2 text-primary/80" strokeWidth={1.7} />
        <Input {...props} className="h-11 rounded-xl pl-11 text-base sm:h-12 md:text-sm" id={id} value={f[key]} onChange={set(key)} />
      </div>
      {err(key)}
    </div>
  );
  const paying = !free && total > 0;
  const disabled = !!busy || (noGateway && total > 0) || enrolled || (!!c.closed && !enrolled);
  const payLabel = busy ? <><Loader2 className="h-4 w-4 animate-spin" />{busy}</> : !paying ? "Complete free enrollment" : <><Lock className="h-4 w-4" />Pay {formatBdt(total)} & complete enrollment</>;
  const head = "flex items-center gap-2.5 text-base font-bold sm:gap-3 sm:text-lg";
  const headIcon = "grid h-8 w-8 shrink-0 sm:h-9 sm:w-9 place-items-center rounded-full bg-primary/15 text-primary";

  return (
    <PublicLayout>
      <div className="relative">
        <div aria-hidden className="dark pointer-events-none absolute inset-x-0 top-0 h-72 bg-stage [mask-image:linear-gradient(to_bottom,black_40%,transparent)]"><div className="absolute inset-0 bg-glow opacity-70" /></div>
        <div className="relative mx-auto max-w-6xl px-3 pb-24 pt-3 sm:px-4 sm:pt-6 lg:pb-14 lg:pt-10">
          <h1 className="sr-only">Complete your enrollment</h1>

          <form onSubmit={submit} noValidate className="checkout-form grid sm:mt-7 overflow-hidden rounded-3xl border border-border bg-card lg:mt-10 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-7 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent">
            {/* Selected item, mobile */}
            <div data-selected-item className="flex items-center gap-3 border-b border-primary/25 bg-primary/10 p-3 lg:hidden">
              {c.cover_url && <img src={c.cover_url} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover ring-1 ring-primary/40" />}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[13px] font-semibold leading-snug">{c.title}</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2"><span className="text-base font-extrabold text-primary">{free ? "Free" : formatBdt(total)}</span>{pct > 0 && <><s className="text-xs text-muted-foreground">{formatBdt(c.price)}</s><span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-primary">{pct}% OFF</span></>}</p>
              </div>
              <span aria-label="Selected" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
            </div>

            <div className="min-w-0 lg:rounded-3xl lg:border lg:border-border lg:bg-card">
              {c.closed && !enrolled && <div className="m-5 mb-0 sm:m-7 sm:mb-0"><EnrollClosed note={c.closedNote} /></div>}
              {enrolled && (
                <div className="m-5 mb-0 rounded-2xl border border-primary/40 bg-primary-soft p-4 text-sm sm:m-7 sm:mb-0">
                  {c.kind === "course" ? <>You already have this course. <Link to="/learn/$slug" params={{ slug: c.slug }} className="font-semibold text-primary underline">Continue learning</Link></> : <>You already have every course in this bundle. <Link to="/dashboard" className="font-semibold text-primary underline">Go to my courses</Link></>}
                </div>
              )}

              {/* Account */}
              <section className="p-4 sm:p-7">
                <h2 className={head}><span className={headIcon}><UserRound className="h-5 w-5" /></span>Your information</h2>
                {!ready ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p> : session ? (
                  <p className="mt-4 flex items-center gap-2 rounded-xl bg-primary/10 p-3.5 text-sm"><CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /><span className="min-w-0 break-words">Signed in as <span className="font-semibold">{session.user.email}</span></span></p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-muted p-1 text-sm sm:mt-5">
                      {(["new", "existing"] as const).map((m) => (
                        <Button key={m} type="button" variant="ghost" aria-pressed={mode === m} onClick={() => setMode(m)} className={`h-9 min-w-0 rounded-full px-2 text-xs sm:h-10 sm:text-sm ${mode === m ? "bg-gradient-cta text-primary-foreground shadow-sm hover:text-primary-foreground" : "text-muted-foreground"}`}>
                          {m === "new" ? "New student" : "I have an account"}
                        </Button>
                      ))}
                    </div>
                    {mode === "new" ? (
                      <div className="mt-3 grid gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-4">
                        {field("fullName", "Full name", UserRound, "fullName", { autoComplete: "name", placeholder: "Your name" })}
                        {field("email", "Email", Mail, "email", { type: "email", autoComplete: "email", placeholder: "you@example.com" })}
                        {field("phone", "Mobile number", Phone, "phone", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "01XXXXXXXXX" })}
                        {field("password", "Create a password", KeyRound, "password", { type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" })}
                      </div>
                    ) : (
                      <div className="mt-3 grid gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-4">
                        {field("identifier", "Email or mobile number", UserRound, "identifier", { autoComplete: "username" })}
                        <div>
                          {field("pw2", "Password", KeyRound, "password", { type: "password", autoComplete: "current-password" })}
                          <Link to="/forgot-password" className="mt-1.5 inline-block text-xs text-primary">Forgot password?</Link>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Payment method */}
              {paying && (
                <section className="border-t border-border p-4 sm:p-7">
                  <h2 className={head}><span className={headIcon}><CreditCard className="h-5 w-5" /></span>Payment method</h2>
                  {gw.isLoading && <p className="mt-4 text-sm text-muted-foreground">Loading payment options…</p>}
                  {noGateway && (
                    <div className="mt-4 rounded-xl border border-dashed border-primary/50 bg-primary-soft p-3 text-sm">
                      Online payment is unavailable. <Link to="/contact" className="font-semibold text-primary underline">Contact us to enroll</Link>.
                    </div>
                  )}
                  <div className={`mt-3 grid gap-2.5 sm:mt-5 sm:gap-3 ${methods.length > 1 ? "max-sm:grid-cols-2" : ""}`}>
                    {methods.map((m) => (
                      <label key={m.id} className={`relative grid cursor-pointer items-center rounded-2xl max-sm:rounded-lg border transition-all max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-1.5 max-sm:px-1.5 max-sm:py-1.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:p-3.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring sm:gap-4 ${gateway === m.id ? "border-primary bg-primary/10 shadow-glow max-sm:bg-gradient-to-b max-sm:from-primary/25 max-sm:to-primary/5 max-sm:shadow-none" : "border-border bg-background/40 hover:border-primary/50"}`}>
                        <span className="flex h-7 w-10 shrink-0 items-center justify-center rounded-md bg-white p-0.5 sm:h-12 sm:w-16 sm:rounded-xl sm:p-1.5"><img src={m.logo} alt="" className="h-full w-full object-contain" /></span>
                        <span className="min-w-0"><span className="block whitespace-nowrap text-[11px] font-bold leading-tight sm:hidden">{m.short}</span><span className="block whitespace-nowrap text-[9px] leading-tight text-muted-foreground sm:hidden">{m.hint}</span><span className="block text-[15px] font-semibold leading-snug max-sm:hidden">{m.title}</span><span className="mt-0.5 block max-sm:hidden text-[11px] leading-snug text-muted-foreground sm:text-xs">{m.text}</span></span>
                        <input type="radio" name="gateway" value={m.id} checked={gateway === m.id} onChange={() => setGateway(m.id)} className="sr-only" />
                        <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition-colors max-sm:absolute max-sm:-right-1.5 max-sm:-top-1.5 max-sm:h-6 max-sm:w-6 sm:h-6 sm:w-6 ${gateway === m.id ? "border-primary bg-primary text-primary-foreground max-sm:border-card max-sm:shadow-glow" : "border-border max-sm:hidden"}`}>{gateway === m.id && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                      </label>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Summary */}
            <aside className="min-w-0 border-t border-border lg:sticky lg:top-24 lg:border-t-0">
              <div className="lg:rounded-[26px] lg:bg-gradient-to-b lg:from-primary/70 lg:via-border lg:to-border lg:p-px lg:shadow-glow">
                <div className="overflow-hidden lg:rounded-[25px] lg:bg-card">
                  <div className="p-4 lg:p-6">
                    <div className="max-lg:hidden">
                      <h2 className="text-xs font-semibold text-primary">Order summary</h2>
                      <div className="mt-3 flex items-center gap-3.5 rounded-2xl border border-border bg-background/40 p-2.5">
                        {c.cover_url && (
                          <div className="relative w-28 shrink-0">
                            <img src={c.cover_url} alt="" className="aspect-[16/10] w-full rounded-xl object-cover" />
                            {pct > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-gradient-cta px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow-glow">{pct}% OFF</span>}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-snug">{c.title}</p>
                          <p className="mt-1 text-[11px] capitalize leading-snug text-muted-foreground">{c.line}</p>
                        </div>
                      </div>
                    </div>
                    <dl className="space-y-2 border-dashed border-border text-[13px] lg:mt-5 lg:space-y-2.5 lg:border-t lg:pt-5 lg:text-sm">
                      <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{c.kind === "bundle" ? "Bundle price" : "Course price"}</dt><dd className={pct > 0 ? "text-muted-foreground line-through" : ""}>{free ? "Free" : formatBdt(c.price)}</dd></div>
                      {pct > 0 && <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-primary"><dt>Discount{c.offer_label ? ` (${c.offer_label})` : ""}</dt><dd>-{formatBdt(Number(c.price) - listTotal)}</dd></div>}
                      {coupon && <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-primary"><dt>Coupon {coupon.code} ({coupon.label}) <button type="button" className="ml-1 text-xs text-muted-foreground underline" onClick={() => { setCoupon(null); setCouponCode(""); }}>Remove</button></dt><dd>-{formatBdt(coupon.discount)}</dd></div>}
                      {!free && !coupon && (couponOpen ? (
                        <div className="flex gap-2 pt-1">
                          <Input aria-label="Coupon code" placeholder="Coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyCoupon(); } }} className="h-10 font-mono uppercase" />
                          <Button type="button" variant="outline" className="h-10" disabled={couponBusy || !couponCode.trim()} onClick={() => void applyCoupon()}>{couponBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}</Button>
                        </div>
                      ) : <button type="button" onClick={() => setCouponOpen(true)} className="text-xs font-medium text-primary underline">Have a coupon code?</button>)}
                    </dl>
                    <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-2 lg:mt-5 lg:py-3.5">
                      <span className="text-sm font-semibold">Total</span>
                      <span className="text-2xl font-extrabold text-primary lg:text-3xl">{free ? "Free" : formatBdt(total)}</span>
                    </div>
                    <Button type="submit" size="lg" className="mt-4 h-auto min-h-14 w-full gap-2 max-lg:min-h-12 whitespace-normal rounded-full px-3 py-3 text-[15px] font-semibold leading-snug shadow-glow" disabled={disabled}>{payLabel}</Button>
                    <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground lg:mt-5 lg:space-y-2.5">
                      {c.guarantee && paying && <li className="flex items-center justify-center gap-2.5 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-center"><BadgeCheck className="h-6 w-6 shrink-0 text-primary" /><span className="text-base font-bold text-foreground lg:text-lg">{c.guarantee}</span></li>}
                      
                      
                    </ul>
                    
                  </div>
                </div>
              </div>
            </aside>

            <div data-mobile-enroll-bar className="scroll-surface fixed inset-x-0 bottom-0 z-30 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
              <Button type="submit" className="h-auto min-h-12 w-full gap-2 whitespace-normal rounded-full px-3 py-2.5 text-sm font-semibold shadow-glow" disabled={disabled}>{payLabel}</Button>
            </div>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
}
