import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Check, CheckCircle2, Headset, KeyRound, Loader2, Lock, Mail, Phone, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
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
type Item = { id: string; slug: string; title: string; cover_url: string | null; price: number | string; sale_price: number | string | null; offer_label?: string | null; line: string; kind: "course" | "bundle"; ownsAll?: boolean; guarantee?: string };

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
  return <CheckoutView c={{ ...c, kind: "course", guarantee, line: `${c.delivery} · ${c.duration_text || "Self-paced"} · ${c.access_days ? `${c.access_days} days access` : "Lifetime access"}` }} />;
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
  const field = (id: string, label: string, I: LucideIcon, key: keyof typeof f, props: React.ComponentProps<typeof Input>) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <I aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-[18px] w-[18px] -translate-y-1/2 text-primary/80" strokeWidth={1.7} />
        <Input {...props} className="h-12 rounded-xl pl-11 text-base md:text-sm" id={id} value={f[key]} onChange={set(key)} />
      </div>
      {err(key)}
    </div>
  );
  const paying = !free && total > 0;
  const disabled = !!busy || (noGateway && total > 0) || enrolled;
  const payLabel = busy ? <><Loader2 className="h-4 w-4 animate-spin" />{busy}</> : !paying ? "Complete free enrollment" : <><Lock className="h-4 w-4" />Pay {formatBdt(total)} & complete enrollment</>;
  const card = "rounded-3xl border border-border bg-card";
  const stepNo = "grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-cta text-sm font-bold text-primary-foreground shadow-glow";
  const steps = ["Your details", ...(paying ? ["Payment"] : []), "Start learning"];

  return (
    <PublicLayout>
      <div className="relative">
        <div aria-hidden className="dark pointer-events-none absolute inset-x-0 top-0 h-72 bg-stage [mask-image:linear-gradient(to_bottom,black_40%,transparent)]"><div className="absolute inset-0 bg-glow opacity-70" /></div>
        <div className="relative mx-auto max-w-6xl px-4 pb-28 pt-6 lg:pb-14 lg:pt-10">
          <header className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary"><ShieldCheck className="h-4 w-4" />Secure checkout</span>
            <h1 className="mt-3 text-2xl font-bold sm:text-4xl">Complete your enrollment</h1>
            <ol className="mx-auto mt-5 flex max-w-xl items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground sm:gap-3 sm:text-xs">
              {steps.map((t, i) => (
                <li key={t} className="flex items-center gap-2 sm:gap-3">
                  {i > 0 && <span aria-hidden className="h-px w-5 bg-primary/40 sm:w-12" />}
                  <span className="flex items-center gap-1.5"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] ${i < steps.length - 1 ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-primary"}`}>{i + 1}</span>{t}</span>
                </li>
              ))}
            </ol>
          </header>

          <form onSubmit={submit} noValidate className="mt-7 grid gap-5 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-7">
            <div className="min-w-0 space-y-5">
              {enrolled && (
                <div className="rounded-2xl border border-primary/40 bg-primary-soft p-4 text-sm">
                  {c.kind === "course" ? <>You already have this course. <Link to="/learn/$slug" params={{ slug: c.slug }} className="font-semibold text-primary underline">Continue learning</Link></> : <>You already have every course in this bundle. <Link to="/dashboard" className="font-semibold text-primary underline">Go to my courses</Link></>}
                </div>
              )}

              {/* Account */}
              <section className={`${card} p-5 sm:p-7`}>
                <h2 className="flex items-center gap-3 text-lg font-bold"><span className={stepNo}>1</span>Your information</h2>
                {!ready ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p> : session ? (
                  <p className="mt-4 flex items-center gap-2 rounded-xl bg-primary/10 p-3.5 text-sm"><CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /><span className="min-w-0 break-words">Signed in as <span className="font-semibold">{session.user.email}</span></span></p>
                ) : (
                  <>
                    <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-muted p-1 text-sm">
                      {(["new", "existing"] as const).map((m) => (
                        <Button key={m} type="button" variant="ghost" aria-pressed={mode === m} onClick={() => setMode(m)} className={`h-10 min-w-0 rounded-full px-2 text-xs sm:text-sm ${mode === m ? "bg-gradient-cta text-primary-foreground shadow-sm hover:text-primary-foreground" : "text-muted-foreground"}`}>
                          {m === "new" ? "New student" : "I have an account"}
                        </Button>
                      ))}
                    </div>
                    {mode === "new" ? (
                      <div className="mt-5 grid gap-4 sm:grid-cols-2">
                        {field("fullName", "Full name", UserRound, "fullName", { autoComplete: "name", placeholder: "Your name" })}
                        {field("email", "Email", Mail, "email", { type: "email", autoComplete: "email", placeholder: "you@example.com" })}
                        {field("phone", "Mobile number", Phone, "phone", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "01XXXXXXXXX" })}
                        {field("password", "Create a password", KeyRound, "password", { type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" })}
                      </div>
                    ) : (
                      <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
                <section className={`${card} p-5 sm:p-7`}>
                  <h2 className="flex items-center gap-3 text-lg font-bold"><span className={stepNo}>2</span>Payment method</h2>
                  {gw.isLoading && <p className="mt-4 text-sm text-muted-foreground">Loading payment options…</p>}
                  {noGateway && (
                    <div className="mt-4 rounded-xl border border-dashed border-primary/50 bg-primary-soft p-3 text-sm">
                      Online payment is unavailable. <Link to="/contact" className="font-semibold text-primary underline">Contact us to enroll</Link>.
                    </div>
                  )}
                  <div className="mt-5 grid gap-3">
                    {methods.map((m) => (
                      <label key={m.id} className={`grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border p-3.5 transition-all focus-within:ring-2 focus-within:ring-ring sm:gap-4 ${gateway === m.id ? "border-primary bg-primary/10 shadow-glow" : "border-border bg-background/40 hover:border-primary/50"}`}>
                        <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-white p-1.5"><img src={m.logo} alt="" className="h-full w-full object-contain" /></span>
                        <span className="min-w-0"><span className="block text-sm font-semibold sm:text-[15px]">{m.title}</span><span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground sm:text-xs">{m.text}</span></span>
                        <input type="radio" name="gateway" value={m.id} checked={gateway === m.id} onChange={() => setGateway(m.id)} className="sr-only" />
                        <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition-colors ${gateway === m.id ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{gateway === m.id && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                      </label>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Summary */}
            <aside className="min-w-0 lg:sticky lg:top-24">
              <div className="rounded-[26px] bg-gradient-to-b from-primary/70 via-border to-border p-px shadow-glow">
                <div className="overflow-hidden rounded-[25px] bg-card">
                  {c.cover_url && (
                    <div className="relative">
                      <img src={c.cover_url} alt="" className="aspect-[16/9] w-full object-cover" />
                      {pct > 0 && <span className="absolute right-3 top-3 rounded-full bg-gradient-cta px-3 py-1 text-xs font-bold text-primary-foreground shadow-glow">{pct}% OFF</span>}
                    </div>
                  )}
                  <div className="p-5 sm:p-6">
                    <h2 className="text-xs font-semibold text-primary">Order summary</h2>
                    <p className="mt-1.5 text-lg font-bold leading-snug">{c.title}</p>
                    <p className="mt-1.5 text-xs capitalize text-muted-foreground">{c.line}</p>
                    <dl className="mt-5 space-y-2.5 border-t border-dashed border-border pt-5 text-sm">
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
                    <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3.5">
                      <span className="text-sm font-semibold">Total</span>
                      <span className="text-3xl font-extrabold text-primary">{free ? "Free" : formatBdt(total)}</span>
                    </div>
                    <Button type="submit" size="lg" className="mt-4 h-auto min-h-14 w-full gap-2 whitespace-normal rounded-full px-3 py-3 text-[15px] font-semibold leading-snug shadow-glow" disabled={disabled}>{payLabel}</Button>
                    <ul className="mt-5 space-y-2.5 text-xs text-muted-foreground">
                      {c.guarantee && paying && <li className="flex items-center gap-2.5"><BadgeCheck className="h-[18px] w-[18px] shrink-0 text-primary" /><span className="font-semibold text-foreground">{c.guarantee}</span></li>}
                      <li className="flex items-center gap-2.5"><Lock className="h-[18px] w-[18px] shrink-0 text-primary" />{free ? "No payment required" : "Secure payment · Access after confirmation"}</li>
                      <li className="flex items-center gap-2.5"><Headset className="h-[18px] w-[18px] shrink-0 text-primary" /><span>Need help? <Link to="/contact" className="underline">Contact us</Link></span></li>
                    </ul>
                    <p className="mt-4 text-center text-[11px] text-muted-foreground">By continuing you agree to our <Link to="/$slug" params={{ slug: "terms" }} className="underline">Terms</Link> and <Link to="/$slug" params={{ slug: "refund-policy" }} className="underline">Refund Policy</Link>.</p>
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
