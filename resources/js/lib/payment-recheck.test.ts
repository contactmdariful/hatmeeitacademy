// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
const s = vi.hoisted(() => ({ before: {} as any, after: {} as any, error: null as any, readError: null as any, bkash: vi.fn(), ps: vi.fn(), permission: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain: any = { middleware: () => chain, inputValidator: () => chain, handler: (h: any) => ({ handler: h }) }; return chain;
} }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => {
  const chain: any = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: s.before, error: s.error }), single: async () => ({ data: s.after, error: s.readError }) }; return chain;
} } }));
vi.mock("./server/payments.server", () => ({ verifyBkash: s.bkash, verifyPaystation: s.ps }));
import { recheckOrder, getMyOrder } from "./payments.functions";
const action = recheckOrder as unknown as { handler: (args: any) => Promise<any> };
const args = () => ({ data: { orderNumber: "MOCK" }, context: { userId: "owner", supabase: { rpc: s.permission } } });
beforeEach(() => {
  vi.clearAllMocks();
  s.before = { id: "o", user_id: "owner", status: "pending", payment_attempts: [{ gateway: "bkash", gateway_payment_id: "STORED123" }, { gateway: "paystation", invoice_number: "STORED-1" }] };
  s.after = { id: "o", status: "paid", order_number: "MOCK", course: { slug: "course" } }; s.error = null; s.readError = null;
  s.permission.mockResolvedValue({ data: false }); s.bkash.mockResolvedValue({ result: "paid" }); s.ps.mockResolvedValue({ result: "already_paid" });
});
it("verifies both gateways using stored identifiers and returns authoritative order", async () => {
  expect(await action.handler(args())).toEqual({ status: "paid", order: s.after });
  expect(s.bkash).toHaveBeenCalledWith("STORED123"); expect(s.ps).toHaveBeenCalledWith("STORED-1");
});
it.each(["paid", "refunded", "failed", "cancelled"])("does not verify or reopen a %s order", async (status) => {
  s.before.status = status; s.after.status = status; expect((await action.handler(args())).status).toBe(status);
  expect(s.bkash).not.toHaveBeenCalled(); expect(s.ps).not.toHaveBeenCalled();
});
it("denies another user's order before gateway calls", async () => {
  s.before.user_id = "other"; await expect(action.handler(args())).rejects.toThrow("permission"); expect(s.bkash).not.toHaveBeenCalled();
});
it("allows authorized finance recheck", async () => {
  s.before.user_id = "other"; s.permission.mockResolvedValue({ data: true }); await action.handler(args());
  expect(s.permission).toHaveBeenCalledWith("has_permission", { _user_id: "owner", _permission: "payments.view" });
});
it("an ambiguous result remains pending", async () => {
  s.after.status = "pending"; s.bkash.mockResolvedValue({ result: "pending" }); s.ps.mockResolvedValue({ result: "pending" });
  expect((await action.handler(args())).status).toBe("pending");
});
it("network failure never returns a false failed status", async () => {
  s.bkash.mockRejectedValueOnce(new Error("timeout")); await expect(action.handler(args())).rejects.toThrow("timeout");
});
it("database lookup and readback failures do not return cached pending status", async () => {
  s.error = {}; await expect(action.handler(args())).rejects.toThrow("Could not check"); expect(s.bkash).not.toHaveBeenCalled();
  s.error = null; s.readError = {}; await expect(action.handler(args())).rejects.toThrow("Could not refresh");
});
it("order read failures are errors, not missing or failed orders", async () => {
  const chain: any = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: null, error: {} }) };
  const read = getMyOrder as unknown as { handler: (args: any) => Promise<any> };
  await expect(read.handler({ data: { orderNumber: "MOCK" }, context: { userId: "owner", supabase: { from: () => chain } } })).rejects.toThrow("Could not load");
});