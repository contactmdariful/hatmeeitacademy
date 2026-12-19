import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { getRouter } from "./router";
import "./styles.css";

/**
 * After a new release the old hashed files are gone. A tab that was opened before the release then fails to load
 * the next page's code ("This page didn't load"). Reload once to pick up the new release; the guard stops loops.
 */
const RELOAD_KEY = "hatmee-chunk-reload";
function reloadForNewRelease(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* storage blocked: reload once anyway */ }
  window.location.reload();
  return true;
}
window.addEventListener("vite:preloadError", (e) => { if (reloadForNewRelease()) e.preventDefault(); });
window.addEventListener("unhandledrejection", (e) => {
  const m = String((e.reason as { message?: string } | undefined)?.message ?? e.reason ?? "");
  if (/dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(m)) reloadForNewRelease();
});

createRoot(document.getElementById("root")!).render(<RouterProvider router={getRouter()} />);
