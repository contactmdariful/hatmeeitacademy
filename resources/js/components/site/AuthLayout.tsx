import type { ReactNode } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import heroImage from "@/assets/hero-entrepreneur.webp";
import { siteSettingsQuery } from "@/lib/site.functions";
import { Logo } from "./Logo";
import { usePreloadHome } from "@/hooks/use-preload-home";

export function AuthLayout({ children, title, text }: { children: ReactNode; title: ReactNode; text: string }) {
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  usePreloadHome();
  return <div className="relative grid min-h-screen bg-app lg:grid-cols-2">
    <div className="pointer-events-none absolute inset-0 bg-auth-pattern" />
    <div className="relative hidden h-screen overflow-hidden border-r border-border bg-stage px-10 py-8 lg:sticky lg:top-0 lg:flex lg:flex-col xl:px-14">
      <div className="pointer-events-none absolute inset-0 bg-auth-pattern" />
      <div className="pointer-events-none absolute inset-0 bg-glow" />
      <div className="pointer-events-none absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -left-20 bottom-0 h-72 w-72 rounded-full bg-amber/10 blur-3xl" />
      <div className="relative z-10"><Logo logoUrl={settings.logo_url} name={settings.site_name} /></div>
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 py-6">
        <div className="relative flex min-h-0 items-center justify-center">
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[min(40vh,20rem)] w-[min(40vh,20rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/25" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[min(52vh,26rem)] w-[min(52vh,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/15" />
          <img src={heroImage} alt="Digital business entrepreneur" width={760} height={943} className="relative h-[min(42vh,22rem)] w-auto object-contain drop-shadow-2xl" decoding="async" />
        </div>
        <div className="max-w-lg text-center">
          <h1 className="text-3xl font-bold leading-tight xl:text-4xl">{title}</h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground xl:text-base">{text}</p>
        </div>
      </div>
      <p className="relative z-10 text-center text-xs text-muted-foreground">{settings.site_name}</p>
    </div>
    <div className="relative flex items-center justify-center overflow-hidden bg-stage px-4 py-10 sm:px-10 lg:bg-none">
      <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl lg:hidden" />
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex justify-center lg:hidden"><Logo logoUrl={settings.logo_url} name={settings.site_name} imgClassName="h-14" /></div>
        <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-card/80 p-6 shadow-glow surface-glass backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
          {children}
        </div>
      </div>
    </div>
  </div>;
}