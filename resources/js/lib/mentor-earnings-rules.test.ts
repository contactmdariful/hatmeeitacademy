import { describe, expect, it } from "vitest";
import { earningsBalances, revenueSplit } from "./mentor-earnings-rules";
describe("mentor compensation", () => {
  it("never rounds multiple mentors beyond received revenue",()=>expect(revenueSplit(0.01,[50,50])).toEqual({mentors:[0.01,0],academy:0}));
  it("allocates 30% to Mentor and 70% to Academy", () => expect(revenueSplit(1000,[30])).toEqual({mentors:[300],academy:700}));
  it("rejects allocations above course revenue", () => expect(() => revenueSplit(1000,[60,50])).toThrow());
  it("preserves cents in the Academy remainder", () => expect(revenueSplit(2999,[30])).toEqual({mentors:[899.7],academy:2099.3}));
  it("reverses refunded earnings without rewriting paid history", () => expect(earningsBalances([{amount:300,approved_at:"2026-10-23"},{amount:-300,approved_at:"2026-10-23"}],[{amount:300,status:"paid"}])).toMatchObject({total:0,paid:300,available:-300}));
  it("reserves pending payouts from approved funds only", () => expect(earningsBalances([{amount:300,approved_at:"2026-10-23"},{amount:100,approved_at:null}],[{amount:200,status:"pending"}])).toMatchObject({pending:100,approved:300,reserved:200,available:100}));
});