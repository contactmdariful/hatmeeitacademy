import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Public change counter carries no private course or learner data. */
export function CourseFreshness() {
  const qc = useQueryClient();
  useEffect(() => {
    let previous: number | undefined;
    let stopped = false;
    let running = false;
    async function check() {
      if (stopped || running || document.hidden) return;
      running = true;
      try {
        const { data } = await supabase.from("course_public_revision").select("version").eq("id", 1).maybeSingle();
        if (stopped || !data) return;
        if (previous !== undefined && previous !== data.version) {
          qc.invalidateQueries({ queryKey: ["public"] });
          qc.invalidateQueries({ queryKey: ["me"] });
        }
        previous = data.version;
      } finally { running = false; }
    }
    void check();
    const timer = window.setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [qc]);
  return null;
}