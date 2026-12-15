import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { myAccessQuery } from "@/lib/access.functions";
import { AdminShell } from "@/components/admin/AdminShell";
import { dashboardPath } from "@/lib/access-rules";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    const access = await context.queryClient.ensureQueryData(myAccessQuery());
    if (!["super_admin", "staff"].includes(access.accessType) || !access.permissions.includes("dashboard.view")) throw redirect({ to: dashboardPath(access.accessType) });
  },
  head: () => ({ meta: [{ title: "Admin — Hatmee IT Academy" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage admin at Hatmee IT Academy." }, { property: "og:title", content: "Admin — Hatmee IT Academy" }, { property: "og:description", content: "Manage admin at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminLayout,
  errorComponent: AdminError,
});

function AdminLayout() { return <AdminShell><Outlet /></AdminShell>; }

function AdminError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const unauthorized = /unauthorized|invalid token|jwt/i.test((error as Error)?.message ?? "");
  useEffect(() => {
    if (unauthorized) router.navigate({ to: "/admin-login", search: { redirect: window.location.pathname } as any, replace: true });
  }, [unauthorized, router]);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-semibold">{unauthorized ? "Your session has expired" : "This page couldn't load"}</p>
      <p className="text-sm text-muted-foreground">{unauthorized ? "Redirecting you to sign in again…" : (error as Error)?.message}</p>
      {!unauthorized && <button className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => { reset(); router.invalidate(); }}>Try again</button>}
    </div>
  );
}
