import { createFileRoute, redirect } from "@tanstack/react-router";

// Old combined page: email/SMS now live under Settings, tracking under Marketing & Tracking.
export const Route = createFileRoute("/_authenticated/admin/communications")({
  beforeLoad: () => { throw redirect({ to: "/admin/email-settings", replace: true }); },
});
