import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePaymentConfirmation } from "./use-payment-confirmation";

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
const tick = (ms = 3000) => act(() => { vi.advanceTimersByTime(ms); });

it("checks pending payments after three seconds, never while a request is busy", () => {
  const check = vi.fn();
  const { rerender } = renderHook(({ busy }) => usePaymentConfirmation("ORDER", true, busy, check), { initialProps: { busy: false } });
  tick(2999); expect(check).not.toHaveBeenCalled(); tick(1); expect(check).toHaveBeenCalledTimes(1);
  rerender({ busy: true }); tick(9000); expect(check).toHaveBeenCalledTimes(1);
  rerender({ busy: false }); tick(); expect(check).toHaveBeenCalledTimes(2);
});
it("stops after ten checks without declaring payment failure", () => {
  const check = vi.fn(); const { result } = renderHook(() => usePaymentConfirmation("ORDER", true, false, check));
  for (let n = 0; n < 10; n++) tick();
  expect(check).toHaveBeenCalledTimes(10); expect(result.current.exhausted).toBe(true);
  tick(90000); expect(check).toHaveBeenCalledTimes(10);
});
it("stops at sixty seconds even when a gateway request is slow", () => {
  const check = vi.fn(); const { result, rerender } = renderHook(({ busy }) => usePaymentConfirmation("ORDER", true, busy, check), { initialProps: { busy: true } });
  tick(60000); expect(result.current.exhausted).toBe(true);
  rerender({ busy: false }); tick(); expect(check).not.toHaveBeenCalled();
});
it.each(["hidden", "offline"])("pauses when %s", (state) => {
  if (state === "hidden") Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
  else Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
  const check = vi.fn(); renderHook(() => usePaymentConfirmation("ORDER", true, false, check));
  tick(); expect(check).not.toHaveBeenCalled();
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  tick(); expect(check).toHaveBeenCalledTimes(1);
});
it("cancels queued checks on paid status and on unmount", () => {
  const check = vi.fn(); const { rerender, unmount } = renderHook(({ pending }) => usePaymentConfirmation("ORDER", pending, false, check), { initialProps: { pending: true } });
  rerender({ pending: false }); tick(); expect(check).not.toHaveBeenCalled();
  rerender({ pending: true }); unmount(); tick(); expect(check).not.toHaveBeenCalled();
});
it("does not check without an order and resets the budget for a different order", () => {
  const check = vi.fn(); const { result, rerender } = renderHook(({ order }: {order: string | undefined}) => usePaymentConfirmation(order, true, false, check), { initialProps: { order: undefined as string | undefined } });
  tick(); expect(check).not.toHaveBeenCalled(); rerender({ order: "ONE" });
  for (let n = 0; n < 10; n++) tick();
  expect(result.current.exhausted).toBe(true); rerender({ order: "TWO" }); expect(result.current.exhausted).toBe(false);
  tick(); expect(check).toHaveBeenCalledTimes(11);
});