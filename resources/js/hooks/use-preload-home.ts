import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";

/** Warm the homepage in the background so the logo link opens it immediately. */
export function usePreloadHome() {
  const router = useRouter();
  useEffect(() => {
    const id = window.setTimeout(() => { void router.preloadRoute({ to: "/" }).catch(() => undefined); }, 800);
    return () => window.clearTimeout(id);
  }, [router]);
}
