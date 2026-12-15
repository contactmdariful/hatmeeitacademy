import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { CourseFreshness } from "./CourseFreshness";
import { ScrollTopButton } from "./ScrollTopButton";
import { LiveSupportWidget } from "@/components/support/LiveSupportWidget";
import { useVisibleMotion } from "@/hooks/use-visible-motion";

export function PublicLayout({ children }: { children: ReactNode }) {
  const motionRef = useVisibleMotion();
  return (
    <div ref={motionRef} className="public-shell flex min-h-screen flex-col">
      <CourseFreshness />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <ScrollTopButton />
      <LiveSupportWidget />
    </div>
  );
}
