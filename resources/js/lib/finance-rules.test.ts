import { describe, expect, it } from "vitest";
import { adjustmentEffect, dailyRevenue, reconcile, summarize, toCsv, type OrderRow } from "./finance-rules";

const o = (p: Partial<OrderRow>): OrderRow => ({ order_number: "O1", item_title: "C", amount: 1000, status: "paid", gateway: "bkash", created_at: "2026-10-01T00:00:00Z", paid_at: "2026-10-01T00:00:00Z", refunded_at: null, attempts: [{ status: "success", amount: 1000, trx_id: "T", verified_at:"2026-10-01T00:00:00Z" }], ...p });

describe("finance rules", () => {
  it("ignores paid status without verified gateway evidence",()=>{expect(summarize([o({attempts:[]}),o({attempts:[{status:'success',amount:1000,trx_id:'T',verified_at:null}]})],[],[]).gross).toBe(0);});
  it("net sales subtracts refunds from gross", () => {
    const s = summarize([o({}), o({ status: "refunded", amount: 400, attempts:[{status:"success",amount:400,trx_id:"R",verified_at:"2026-10-01T00:00:00Z"}] }), o({ status: "pending" })], [], []);
    expect(s.gross).toBe(1400);
    expect(s.refunded).toBe(400);
    expect(s.netSales).toBe(1000);
  });
  it("expenses always reduce and paid payouts are deducted, pending ones are not", () => {
    expect(adjustmentEffect({ kind: "expense", amount: 200 })).toBe(-200);
    expect(adjustmentEffect({ kind: "correction", amount: -50 })).toBe(-50);
    const s = summarize([o({})], [{ kind: "expense", amount: 200 }], [{ status: "paid", amount: 300 }, { status: "pending", amount: 999 }, { status: "void", amount: 5 }]);
    expect(s.bottomLine).toBe(500);
    expect(s.payoutsPending).toBe(999);
  });
  it("reconcile flags paid without verified payment and amount mismatch", () => {
    expect(reconcile([o({ attempts: [] })])[0]?.problem).toMatch(/no verified/);
    expect(reconcile([o({ attempts: [{ status: "success", amount: 900, trx_id: "T" }] })])[0]?.problem).toMatch(/differs/);
    expect(reconcile([o({ status: "pending" })])[0]?.problem).toMatch(/order is pending/);
    expect(reconcile([o({})])).toEqual([]);
  });
  it("daily revenue uses the Dhaka day", () => {
    expect(dailyRevenue([o({ paid_at: "2026-10-01T19:00:00Z" })])[0]?.day).toBe("2026-10-02");
  });
  it("csv escapes quotes and blocks formulas", () => {
    expect(toCsv([{ a: 'x"y', b: "=SUM(1)", c: -5 }])).toBe('a,b,c\r\n"x""y",\'=SUM(1),-5');
  });
});
