import { cleanup, render, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider, queryOptions } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const s = vi.hoisted(() => ({ read: vi.fn(), recheck: vi.fn(), track: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: any) => <a>{children}</a> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: any) => fn }));
vi.mock("@/lib/payments.functions", () => ({ recheckOrder: s.recheck, payq: { myOrder: (n: string) => queryOptions({ queryKey: ["me", "order", n], queryFn: s.read }) } }));
vi.mock("@/lib/public.functions", () => ({ pq: { course: () => queryOptions({ queryKey: ["public", "course"], queryFn: async () => ({ id: "c" }) }) } }));
vi.mock("@/lib/lms.functions", () => ({ lq: { access: () => queryOptions({ queryKey: ["me", "course-access"], queryFn: s.access }) } }));
vi.mock("@/components/site/Tracking", () => ({ track: s.track }));
import { PaymentResult } from "./PaymentResult";
let qc: QueryClient;
const order = { id: "test-order", order_number: "MOCK", item_title: "Course", amount: 100, currency: "BDT", status: "pending", course: { slug: "course" } };
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  s.read.mockResolvedValue(order); s.recheck.mockResolvedValue({ status: "pending", order }); s.access.mockResolvedValue({ enrolled: false });
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
});
afterEach(() => { cleanup(); qc.clear(); vi.useRealTimers(); });
const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const mount = (props: any = { order: "MOCK", expected: "failed" }) => render(<QueryClientProvider client={qc}><PaymentResult {...props} /></QueryClientProvider>);
it("pending becomes paid automatically and writes authoritative cache before tracking", async () => {
  qc.setQueryData(["me", "order", "MOCK"], order);
  s.recheck.mockResolvedValue({ status: "paid", order: { ...order, status: "paid" } });
  s.read.mockResolvedValue({ ...order, status: "paid" });
  mount(); await flush(3010);
  expect(s.recheck).toHaveBeenCalledWith({ data: { orderNumber: "MOCK" } });
  expect(qc.getQueryData(["me", "order", "MOCK"])).toMatchObject({ status: "paid" });
  expect(s.track).toHaveBeenCalledWith("Purchase", expect.objectContaining({ value: 100, currency: "BDT" }), expect.any(String));
  const count = s.recheck.mock.calls.length; await flush(12000); expect(s.recheck).toHaveBeenCalledTimes(count);
});
it("ten unresolved checks remain pending and never emit Purchase", async () => {
  qc.setQueryData(["me", "order", "MOCK"], order); mount();
  for (let n = 0; n < 10; n++) await flush(3010);
  expect(s.recheck).toHaveBeenCalledTimes(10); expect(qc.getQueryData(["me", "order", "MOCK"])).toMatchObject({ status: "pending" });
  expect(s.track).not.toHaveBeenCalled(); await flush(10000); expect(s.recheck).toHaveBeenCalledTimes(10);
});
it("URL success hint without an enrolled course never emits Purchase or verifies a payment", async () => {
  mount({ course: "course", expected: "success" }); await flush(100);
  expect(s.access).toHaveBeenCalled(); expect(s.recheck).not.toHaveBeenCalled(); expect(s.track).not.toHaveBeenCalled();
});
it("confirmed failed order never polls or emits Purchase", async () => {
  qc.setQueryData(["me", "order", "MOCK"], { ...order, status: "failed" }); mount(); await flush(9000);
  expect(s.recheck).not.toHaveBeenCalled(); expect(s.track).not.toHaveBeenCalled();
});