import { Link } from "@tanstack/react-router";

/** Brand mark. Uses the uploaded logo from site settings when set; otherwise a plain text wordmark. */
export function Logo({ logoUrl, name = "Hatmee IT Academy", inverted = false, imgClassName = "h-9" }: { imgClassName?: string; logoUrl?: string | null | undefined; name?: string | undefined; inverted?: boolean }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label={`${name} home`}>
      {logoUrl ? (
        <img src={logoUrl} alt={name} className={`${imgClassName} w-auto max-w-[260px] object-contain`} />
      ) : (
        <span className={`font-display text-lg font-bold tracking-tight ${inverted ? "text-sidebar-foreground" : "text-foreground"}`}>
          {name}
        </span>
      )}
    </Link>
  );
}
