import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // Local session read (no network hop per page). Every protected server function
    // still verifies the token and RLS, so this only decides where to route the visitor.
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      if (location.pathname.startsWith("/admin")) throw redirect({ to: "/admin-login", search: { redirect: location.href } });
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
    return { user };
  },
  component: () => <Outlet />,
});
