import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("opens CMS editors directly inside admin rather than inside listings", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const resource of ["blog_posts", "testimonials", "pages"]) {
      const edit = router.matchRoutes(`/admin/content/${resource}/record-id/edit`);
      expect(edit.at(-1)?.routeId).toBe("/_authenticated/admin/content/$resource_/$id/edit");
      expect(edit.at(-2)?.routeId).toBe("/_authenticated/admin");
      expect(router.matchRoutes(`/admin/content/${resource}/new`).at(-1)?.routeId).toBe("/_authenticated/admin/content/$resource_/new");
    }
    const policy = router.matchRoutes("/admin/policies/policy-id/edit");
    expect(policy.at(-1)?.routeId).toBe("/_authenticated/admin/policies_/$id/edit");
    expect(policy.at(-2)?.routeId).toBe("/_authenticated/admin");
  });
  it("matches separate Mentor and Course Builder pages",()=>{
    const router=createRouter({routeTree,context:{queryClient:new QueryClient()}});
    expect(router.matchRoutes('/mentor').at(-1)?.routeId).toBe('/_authenticated/mentor/');
    expect(router.matchRoutes('/mentor/payouts').at(-1)?.routeId).toBe('/_authenticated/mentor/payouts');
    expect(router.matchRoutes('/mentor/courses/course-id').at(-1)?.routeId).toBe('/_authenticated/mentor/courses_/$courseId');
    expect(router.matchRoutes('/admin/content/courses/new').at(-1)?.routeId).toBe('/_authenticated/admin/content/courses/new');
    expect(router.matchRoutes('/admin/content/courses/course-id/edit').at(-1)?.routeId).toBe('/_authenticated/admin/content/courses/$id/edit');
  });
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
