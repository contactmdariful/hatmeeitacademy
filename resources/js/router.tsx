import { MutationCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // eslint-disable-next-line prefer-const
  let router: ReturnType<typeof createRouter<typeof routeTree>>;
  // Any successful write anywhere marks all cached data stale and refetches what is
  // on screen, and re-runs route loaders, so saves/deletes show without a reload.
  const mutationCache = new MutationCache({
    onSuccess: () => {
      void queryClient.invalidateQueries();
      void router?.invalidate();
    },
  });
  const queryClient = new QueryClient({
    mutationCache,
    defaultOptions: {
      queries: { staleTime: 20_000, gcTime: 10 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, retry: 1 },
    },
  });

  router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 1000,
    defaultPendingMinMs: 200,
  });

  return router;
};
