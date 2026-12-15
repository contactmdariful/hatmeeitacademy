import { createFileRoute, redirect } from "@tanstack/react-router";

// Old combined page: each provider now has its own Settings or Marketing & Tracking page.
export const Route = createFileRoute("/_authenticated/admin/integrations")({
  beforeLoad: () => { throw redirect({ to: "/admin/email-settings", replace: true }); },
});
