/** Shown while a page's data loads, so visitors never see an empty dark screen. */
export function PagePending() {
  return (
    <div role="status" aria-label="Loading" className="flex min-h-screen flex-col bg-background">
      <div className="mx-auto mt-3 h-16 w-[calc(100%-2rem)] max-w-6xl animate-pulse rounded-full border border-border bg-card/60" />
      <div className="mx-auto mt-16 grid w-full max-w-6xl gap-10 px-4 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="h-6 w-56 animate-pulse rounded-full bg-muted" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-muted" />
          <div className="h-12 w-4/5 animate-pulse rounded-xl bg-muted" />
          <div className="h-24 w-full animate-pulse rounded-xl bg-muted/70" />
          <div className="flex gap-3"><div className="h-12 w-40 animate-pulse rounded-full bg-primary/40" /><div className="h-12 w-40 animate-pulse rounded-full bg-muted" /></div>
        </div>
        <div className="hidden h-96 animate-pulse rounded-3xl bg-muted/50 lg:block" />
      </div>
    </div>
  );
}
