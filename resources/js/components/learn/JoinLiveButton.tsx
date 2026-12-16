import { useState } from "react";
import { Loader2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { joinLive } from "@/lib/batches.functions";
import { isApp, openExternal } from "@/lib/app-mode";

/** Fetches the join link at click time (so it is only released in the class window) and records attendance. */
export function JoinLiveButton({ sessionId, size = "sm", label = "Join Live", className }: { sessionId: string; size?: "sm" | "default"; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    // Open the tab synchronously so pop-up blockers allow it, then point it at the link.
    const win = isApp ? null : window.open("about:blank", "_blank");
    try {
      const { url } = await joinLive(sessionId);
      if (isApp) openExternal(url);
      else if (win) { win.opener = null; win.location.href = url; } else window.location.href = url;
    } catch (e) {
      win?.close();
      toast.error((e as Error).message || "Could not join");
    } finally { setBusy(false); }
  };
  return <Button size={size} className={className} disabled={busy} onClick={go}>{busy ? <Loader2 className="animate-spin" /> : <Video />}{label}</Button>;
}
