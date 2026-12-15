import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useScrollThreshold } from "./use-scroll-threshold";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("coalesces events and updates only when crossing 400 pixels", () => {
  let callback: FrameRequestCallback | undefined;
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0, writable: true });
  const request = vi.fn((cb: FrameRequestCallback) => { callback = cb; return 1; });
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  let renders = 0;
  const { result } = renderHook(() => { renders++; return useScrollThreshold(400); });
  act(() => {
    window.scrollY = 401;
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("scroll"));
  });
  expect(request).toHaveBeenCalledTimes(1);
  act(() => callback?.(16));
  expect(result.current).toBe(true);
  const crossedRenders = renders;
  act(() => { window.scrollY = 600; window.dispatchEvent(new Event("scroll")); callback?.(32); });
  expect(renders).toBe(crossedRenders);
  act(() => { window.scrollY = 400; window.dispatchEvent(new Event("scroll")); callback?.(48); });
  expect(result.current).toBe(false);
});

it("cancels pending frame work on unmount", () => {
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 7));
  const cancel = vi.fn(); vi.stubGlobal("cancelAnimationFrame", cancel);
  const { unmount } = renderHook(() => useScrollThreshold(8));
  act(() => { window.dispatchEvent(new Event("scroll")); });
  unmount();
  expect(cancel).toHaveBeenCalledWith(7);
});