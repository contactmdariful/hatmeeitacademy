import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

/** Legacy /auth URL — kept as a redirect so old links and bookmarks keep working. */
export const Route = createFileRoute("/auth")({
  validateSearch: z.object({
    mode: z.enum(["signin", "signup"]).optional(),
    redirect: z.string().optional(),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: search.mode === "signup" ? "/register" : "/login",
      search: { redirect: search.redirect },
      replace: true,
    });
  },
});
