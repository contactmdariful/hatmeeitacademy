import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useScrollThreshold } from "@/hooks/use-scroll-threshold";
import { LogIn, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "./Logo";
import { HeaderSearch } from "./HeaderSearch";
import { AccountMenu } from "./AccountMenu";
import { siteSettingsQuery } from "@/lib/site.functions";
import { pq } from "@/lib/public.functions";
import { useSession } from "@/hooks/use-session";
import { useSignOut } from "@/hooks/use-sign-out";

export function NavLink({ url, label, className, onClick }: { url: string; label: string; className?: string; onClick?: () => void }) {
  if (/^https?:/.test(url)) return <a href={url} className={className} target="_blank" rel="noopener noreferrer">{label}</a>;
  return <Link to={url} className={className} onClick={onClick} activeProps={{ className: "text-foreground" }}>{label}</Link>;
}

/** Desktop header link with an animated orange underline for the active page. */
function HeaderNavLink({ url, label }: { url: string; label: string }) {
  const cls =
    "relative rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-foreground/5 hover:text-foreground";
  const active = "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_35%,transparent)] hover:bg-primary/20 hover:text-primary";
  if (/^https?:/.test(url)) return <a href={url} target="_blank" rel="noopener noreferrer" className={cls}>{label}</a>;
  return <Link to={url} className={cls} activeProps={{ className: active }}>{label}</Link>;
}

export function SiteHeader() {
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  const { data: nav } = useSuspenseQuery(pq.nav());
  const { session, ready } = useSession();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
   const scrolled = useScrollThreshold(8);
  const items = nav?.header ?? [];

  return (
    <header className="sticky top-0 z-40 py-3">
      <div className={`scroll-surface mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 rounded-full border px-3 pl-5 transition-colors duration-200 mx-3 sm:mx-4 xl:mx-auto ${scrolled ? "border-primary/25 shadow-glow" : "border-border shadow-header"}`}>
        <Logo logoUrl={settings?.logo_url} name={settings?.site_name} imgClassName="-my-3 h-[3.2rem] sm:h-16" />

        <nav className="hidden items-center gap-0.5 rounded-full border border-border/60 bg-background/40 p-1 lg:flex" aria-label="Main">
          {items.map((n) => (
            <HeaderNavLink key={n.id} url={n.url} label={n.label} />
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <HeaderSearch trigger="icon" />
          {ready && session ? (
            <AccountMenu session={session} onSignOut={signOut} />
          ) : (
            <>
              <Button asChild size="sm" className="group h-10 rounded-full pl-1.5 pr-5 shadow-glow"><Link to="/login"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-foreground/15 transition-transform group-hover:scale-110"><LogIn className="h-4 w-4" /></span>Log In</Link></Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 lg:hidden">
          <HeaderSearch trigger="icon" />
          {ready && session ? (
            <AccountMenu session={session} onSignOut={signOut} compact />
          ) : (
            <Button asChild size="sm" className="h-9 rounded-full px-3.5 text-sm shadow-glow">
              <Link to="/login" onClick={() => setOpen(false)}><LogIn className="h-4 w-4" />Log In</Link>
            </Button>
          )}
          <Button variant="ghost" size="icon"
            className="rounded-full text-foreground"
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {open && (
        <div className="mx-3 mt-2 overflow-hidden rounded-2xl border border-border bg-card surface-glass shadow-glow sm:mx-4 lg:hidden">
          <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
            <nav className="flex flex-col" aria-label="Mobile">
              {items.map((n) => (
                <NavLink
                  key={n.id}
                  url={n.url}
                  label={n.label}
                  onClick={() => setOpen(false)}
                  className="border-b border-border/60 py-3.5 text-base font-medium text-foreground/90 last:border-0 hover:text-primary"
                />
              ))}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
