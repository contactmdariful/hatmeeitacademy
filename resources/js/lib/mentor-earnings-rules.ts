export function revenueSplit(revenue: number, percentages: number[]) {
  if (!Number.isFinite(revenue) || revenue < 0 || percentages.some((p) => !Number.isFinite(p) || p < 0 || p > 100) || percentages.reduce((s,p) => s+p,0)>100) throw new Error("Invalid allocation");
  const cents = Math.round(revenue*100);
  let remaining=cents;
  const mentorCents = percentages.map((p) => {const share=Math.min(remaining,Math.round(cents*p/100));remaining-=share;return share;});
  return { mentors: mentorCents.map((n) => n/100), academy: (cents-mentorCents.reduce((s,n) => s+n,0))/100 };
}
export function earningsBalances(entries: { amount: number | string; approved_at: string | null }[], payouts: { amount: number | string; status: string }[]) {
  const sum = (list: { amount: number | string }[]) => Math.round(list.reduce((s,r) => s+Number(r.amount),0)*100)/100;
  const approved = sum(entries.filter((e) => e.approved_at));
  const paid = sum(payouts.filter((p) => p.status === "paid"));
  const reserved = sum(payouts.filter((p) => ["pending","approved"].includes(p.status)));
  return { pending: sum(entries.filter((e) => !e.approved_at)), approved, paid, reserved, available: Math.round((approved-paid-reserved)*100)/100, total: sum(entries) };
}