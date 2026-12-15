import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy /auth URL — kept as a redirect so old links and bookmarks keep working. */
export const Route = createFileRoute("/auth")({
  validateSearch: (s: SearchRaw) => ({ mode: sp.oneOf(s.mode, ["signin", "signup"] as const), redirect: sp.str(s.redirect) }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: search.mode === "signup" ? "/register" : "/login",
      search: { redirect: search.redirect },
      replace: true,
    });
  },
});
