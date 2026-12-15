import { type CSSProperties } from "react";
import { useScrollThreshold } from "@/hooks/use-scroll-threshold";
import { ArrowUp } from "lucide-react";
import { Button } from '@/components/ui/button';
import { useFloatingBottomInset } from './useFloatingBottomInset';

/**
 * Floating back-to-top control for public pages.
 * Hidden at the top of the page, fades in once the visitor scrolls down,
 * and stays fixed at the bottom-right while scrolling.
 */
export function ScrollTopButton() {
  const visible = useScrollThreshold(400);
  const bottomInset = useFloatingBottomInset();

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Back to top"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      style={{ '--floating-bottom-inset': `${bottomInset}px` } as CSSProperties}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}
      className={`fixed bottom-[calc(var(--floating-bottom-inset)+max(1.25rem,env(safe-area-inset-bottom)))] right-5 z-50 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-header transition-[transform,opacity,background-color,border-color,color] duration-200 hover:border-primary hover:bg-primary hover:text-primary-foreground ${
        visible ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <ArrowUp className="h-5 w-5" />
    </Button>
  );
}
