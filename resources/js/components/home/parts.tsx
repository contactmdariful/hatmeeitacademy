import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Globe, Store, TrendingUp, Palette, Target, Briefcase, Clock, LifeBuoy, Megaphone, Video, Cpu, Layers, Users, BarChart3, Sparkles, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { splitHighlight } from "@/lib/home-rules";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  globe: Globe, store: Store, trending: TrendingUp, palette: Palette, target: Target, briefcase: Briefcase, clock: Clock,
  lifebuoy: LifeBuoy, megaphone: Megaphone, video: Video, cpu: Cpu, layers: Layers, users: Users, chart: BarChart3,
};

export function HomeIcon({ name, className }: { name?: string | undefined; className?: string }) {
  const I = (name && ICONS[name]) || Sparkles;
  return <I className={className} aria-hidden="true" />;
}

/** Renders text, colouring **wrapped** parts with the brand orange. */
export function Hi({ text }: { text: string }) {
  return <>{splitHighlight(text).map((p, i) => (p.hi ? <span key={i} className="text-primary">{p.text}</span> : <span key={i}>{p.text}</span>))}</>;
}

/** Internal paths use the router; query strings, hashes and external links fall back to <a>. */
export function SmartLink({ url, children, className, onClick }: { url: string; children: ReactNode; className?: string; onClick?: () => void }) {
  if (/^https?:/.test(url)) return <a href={url} className={className} target="_blank" rel="noopener noreferrer">{children}</a>;
  if (/[?#]/.test(url)) return <a href={url} className={className} onClick={onClick}>{children}</a>;
  return <Link to={url as any} className={className} onClick={onClick}>{children}</Link>;
}

export function Cta({ label, url, variant = "default", size = "lg", className }: { label: string; url: string; variant?: "default" | "outline" | "secondary" | "ghost"; size?: "lg" | "default"; className?: string }) {
  if (!label || !url) return null;
  return <Button asChild variant={variant} size={size} className={cn("rounded-full", className)}><SmartLink url={url}>{label}</SmartLink></Button>;
}

export function SectionHead({ eyebrow, heading, sub, center, className }: { eyebrow?: string | undefined; heading: string; sub?: string | undefined; center?: boolean; className?: string | undefined }) {
  return (
    <div className={cn("max-w-2xl", center && "mx-auto text-center", className)}>
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>}
      {heading && <h2 className="mt-3 text-balance text-2xl font-bold leading-snug sm:text-3xl lg:text-4xl"><Hi text={heading} /></h2>}
      {sub && <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">{sub}</p>}
    </div>
  );
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}
