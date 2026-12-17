import { resetConsent } from "@/components/site/Tracking";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Facebook, Instagram, Youtube, Linkedin, Globe, Mail, Phone, MapPin, MessageCircle } from "lucide-react";
import { siteSettingsQuery } from "@/lib/site.functions";
import { pq } from "@/lib/public.functions";
import { footerLine } from "@/lib/home-rules";
import { supportConfig } from "@/lib/live-support-admin.functions";
import { whatsappLink } from "@/lib/live-support-rules";
import { NavLink } from "./SiteHeader";
import { AppDownloadBadge } from "./AppDownloadBadge";
import bkashLogo from "@/assets/bkash-logo.webp";
import paystationLogo from "@/assets/paystation-logo.webp";
import visaLogo from "@/assets/pay-visa.svg";
import mastercardLogo from "@/assets/pay-mastercard.svg";

// Only methods the checkout really offers: bKash, plus Nagad, Rocket and cards through PayStation.
const ACCEPTED: { name: string; logo?: string; color?: string }[] = [
  { name: "bKash", logo: bkashLogo },
  { name: "Nagad", color: "#E2231A" },
  { name: "Rocket", color: "#8C3494" },
  { name: "Visa", logo: visaLogo },
  { name: "Mastercard", logo: mastercardLogo },
  { name: "PayStation", logo: paystationLogo },
];

const SOCIAL: Record<string, typeof Globe> = { facebook: Facebook, instagram: Instagram, youtube: Youtube, linkedin: Linkedin };

export function SiteFooter() {
  const { data: s } = useSuspenseQuery(siteSettingsQuery());
  const { data: support } = useQuery({ queryKey: ["public", "support-config"], queryFn: () => supportConfig() });
  const wa = support ? whatsappLink(support.whatsapp_number, support.whatsapp_message) : null;
  const { data: nav } = useSuspenseQuery(pq.nav());
  const { data: f } = useSuspenseQuery(pq.footer());
  const name = s?.site_name ?? "Hatmee IT Academy";
  const titles = (f?.items ?? []).map((i) => i.title);
  const cols = [
    { title: titles[0] || "Explore", links: nav?.columns.explore ?? [] },
    { title: titles[1] || "Support", links: nav?.columns.support ?? [] },
    { title: titles[2] || "Policies", links: nav?.columns.policies ?? [] },
  ].filter((c) => c.links.length > 0);
  const socials = Object.entries((s?.social_links ?? {}) as Record<string, string>).filter(([, u]) => typeof u === "string" && /^https:\/\//.test(u));

  return (
    <footer className="dark relative overflow-hidden bg-stage text-foreground">
      {/* orange brand hairline + soft glow */}
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-cta" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-glow opacity-40" aria-hidden />

      {/* giant logo watermark behind everything */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden" aria-hidden>
        {s?.logo_url ? (
          <img src={s.logo_url} alt="" className="h-64 w-auto max-w-[92%] translate-y-6 object-contain opacity-[0.05] sm:h-80 lg:h-[26rem]" loading="lazy" />
        ) : (
          <span className="font-display text-[16vw] font-black leading-none tracking-tight text-foreground opacity-[0.035] sm:text-[11vw]">{name}</span>
        )}
      </div>

      <div className="relative mx-auto grid max-w-7xl gap-x-8 gap-y-12 px-4 pb-14 pt-16 sm:px-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.35fr_0.9fr_0.95fr_0.95fr_1.25fr]">
        <div className="md:col-span-2 lg:col-span-3 xl:col-span-1">
          {s?.logo_url ? (
            <img src={s.logo_url} alt={name} className="h-11 w-auto" loading="lazy" />
          ) : (
            <p className="font-display text-xl font-bold">{name}</p>
          )}
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">{f?.body || s?.tagline}</p>

          <AppDownloadBadge className="mt-6" />

          {socials.length > 0 && (
            <div className="mt-6 flex gap-2.5">
              {socials.map(([k, u]) => {
                const I = SOCIAL[k.toLowerCase()] ?? Globe;
                return (
                  <a
                    key={k}
                    href={u}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={k}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-primary-foreground hover:shadow-glow"
                  >
                    <I className="h-4 w-4" />
                  </a>
                );
              })}
            </div>
          )}
        </div>

        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-foreground">
              <span className="h-1 w-4 rounded-full bg-gradient-cta" aria-hidden />
              {c.title}
            </p>
            <ul className="mt-5 space-y-3 text-sm">
              {c.links.map((n) => (
                <li key={n.id}>
                  <NavLink url={n.url} label={n.label} className="text-muted-foreground transition-colors hover:text-primary" />
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {(s?.contact_email || s?.contact_phone || s?.address || wa) && (
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-foreground">
            <span className="h-1 w-4 rounded-full bg-gradient-cta" aria-hidden />
            Contact
          </p>
          <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
            {s?.contact_email && (
              <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 shrink-0 text-primary" /><a href={`mailto:${s.contact_email}`} className="min-w-0 break-all hover:text-foreground">{s.contact_email}</a></li>
            )}
            {s?.contact_phone && (
              <li className="flex items-center gap-2.5"><Phone className="h-4 w-4 shrink-0 text-primary" /><a href={`tel:${s.contact_phone}`} className="hover:text-foreground">{s.contact_phone}</a></li>
            )}
            {wa && support?.whatsapp_number && (
              <li className="flex items-center gap-2.5"><MessageCircle className="h-4 w-4 shrink-0 text-primary" /><a href={wa} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">+{support.whatsapp_number}</a></li>
            )}
            {s?.address && (
              <li className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 whitespace-pre-line break-words">{s.address}</span></li>
            )}
          </ul>
        </div>
        )}
      </div>

      <div className="relative mx-auto max-w-7xl px-4 pb-6 sm:px-6">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-white/95 px-4 py-3 sm:flex-row sm:gap-5 sm:px-6">
          <div className="text-center sm:border-r sm:border-black/10 sm:pr-5 sm:text-left">
            <p className="text-sm font-bold leading-tight text-neutral-900">We Accept</p>
            <p className="text-xs leading-tight text-neutral-500">Secure payment methods</p>
          </div>
          <ul className="flex flex-1 flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:justify-around">
            {ACCEPTED.map((m) => (
              <li key={m.name} className="flex h-8 items-center">
                {m.logo
                  ? <img src={m.logo} alt={m.name} loading="lazy" className="h-7 w-auto max-w-[80px] object-contain sm:h-8" />
                  : <span className="text-base font-extrabold italic tracking-tight sm:text-lg" style={{ color: m.color }}>{m.name}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="relative border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>{footerLine(s?.footer_text, name, new Date().getFullYear())}</p>
          <button type="button" className="underline underline-offset-2 transition-colors hover:text-primary" onClick={resetConsent}>Cookie preferences</button>
        </div>
      </div>
    </footer>
  );
}
