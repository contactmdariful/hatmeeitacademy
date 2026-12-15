import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "./PublicLayout";

export function RouteError({ error }: { error: unknown }) {
  const router = useRouter();
  console.error(error);
  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please try again in a moment.</p>
        <Button className="mt-6" onClick={() => router.invalidate()}>Try again</Button>
      </div>
    </PublicLayout>
  );
}

export function RouteNotFound({ what = "page" }: { what?: string }) {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Not found</p>
        <h1 className="mt-2 text-3xl font-bold">We couldn't find that {what}</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been moved or is no longer available.</p>
        <Button asChild className="mt-6"><Link to="/">Go home</Link></Button>
      </div>
    </PublicLayout>
  );
}
