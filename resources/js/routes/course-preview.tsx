import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CourseSalesPage } from "@/components/site/CourseSalesPage";
import type { PageDesign } from "@/lib/course-page";

/**
 * Admin-only helper page: shows the course page for whatever the Page Design editor sends it.
 * Same-origin postMessage only; it fetches nothing and links go nowhere.
 */
export const Route = createFileRoute("/course-preview")({
  head: () => ({ meta: [{ title: "Preview" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: PreviewPage,
});

function PreviewPage() {
  const [data, setData] = useState<{ c: any; design: PageDesign } | null>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const m = e.data as { type?: string; c?: unknown; design?: unknown; id?: string };
      if (m?.type === "hm-preview-data" && m.c && m.design) setData({ c: m.c, design: m.design as PageDesign });
      if (m?.type === "hm-preview-scroll" && m.id) {
        document.querySelector(`[data-sid="${CSS.escape(m.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const sid = (e.target as Element | null)?.closest?.("[data-sid]")?.getAttribute("data-sid");
      if (sid) window.parent.postMessage({ type: "hm-preview-click", id: sid }, window.location.origin);
    };
    window.addEventListener("message", onMessage);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", (e) => e.preventDefault(), true);
    window.parent.postMessage({ type: "hm-preview-ready" }, window.location.origin);
    return () => { window.removeEventListener("message", onMessage); document.removeEventListener("click", onClick, true); };
  }, []);
  if (!data) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading preview…</div>;
  return <CourseSalesPage c={data.c} design={data.design} preview />;
}
