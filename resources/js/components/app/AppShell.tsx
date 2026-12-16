import { Link, redirect, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { BookOpen, ClipboardList, Home, UserRound, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export async function requireAppSession() {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.user) throw redirect({ to: "/app/login", replace: true });
}

const tabs = [
  { to: "/app", label: "Home", icon: Home },
  { to: "/app/courses", label: "Classes", icon: BookOpen },
  { to: "/app/live", label: "Live", icon: Video },
  { to: "/app/assignments", label: "Assignment", icon: ClipboardList },
  { to: "/app/profile", label: "Profile", icon: UserRound },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") });
  return (
    <div className="min-h-dvh bg-background pb-24">
      <main className="mx-auto max-w-xl px-4 pt-5">{children}</main>
      <nav aria-label="App navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {tabs.map((t) => {
            const on = path === t.to;
            return (
              <Link key={t.to} to={t.to} replace aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-1 py-2 text-[10px] font-semibold ${on ? "text-primary" : "text-muted-foreground"}`}>
                <span className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${on ? "bg-primary-soft" : ""}`}><t.icon className="h-5 w-5" /></span>
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
