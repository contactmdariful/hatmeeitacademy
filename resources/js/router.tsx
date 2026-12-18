import { MutationCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

/** Shown only if a page takes more than a moment: a light skeleton instead of a frozen screen. */
function PagePending() {
  return (
    <div className="mx-auto w-full max-w-6xl animate-pulse space-y-4 px-4 py-10" role="status" aria-label="Loading">
      <div className="h-8 w-1/3 rounded-lg bg-muted" />
      <div className="h-56 rounded-2xl bg-muted" />
      <div className="grid gap-4 sm:grid-cols-3"><div className="h-32 rounded-xl bg-muted" /><div className="h-32 rounded-xl bg-muted" /><div className="h-32 rounded-xl bg-muted" /></div>
    </div>
  );
}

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
    defaultPendingMs: 120,
    defaultPendingMinMs: 250,
    defaultPendingComponent: PagePending,
  });

  return router;
};
