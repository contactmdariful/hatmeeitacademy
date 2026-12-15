import { dehydrate, QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { expect, it, vi } from "vitest";

it("restores loaded homepage data before the first client query without another request", async () => {
  const serverClient = new QueryClient();
  const key = ["public", "home-payload"];
  const payload = { sections: [{ key: "hero", title: "Hatmee IT Academy" }] };
  serverClient.setQueryData(key, payload);
  const queryClient = new QueryClient();
  const routeTree = createRootRouteWithContext<{ queryClient: QueryClient }>()({});
  const router = createRouter({ routeTree, context: { queryClient }, isServer: false });
  setupRouterSsrQueryIntegration({ router, queryClient, wrapQueryClient: false });
  const stream = new ReadableStream({ start(controller) { controller.close(); } });
  await router.options.hydrate?.({ query: { initial: dehydrate(serverClient).queries, stream } });
  const fetchHome = vi.fn(async () => ({ sections: [] }));
  expect(await queryClient.ensureQueryData({ queryKey: key, queryFn: fetchHome, staleTime: 60_000 })).toEqual(payload);
  expect(fetchHome).not.toHaveBeenCalled();
  expect(router.options.Wrap).toBeUndefined();
  expect(new QueryClient().getQueryData(key)).toBeUndefined();
});