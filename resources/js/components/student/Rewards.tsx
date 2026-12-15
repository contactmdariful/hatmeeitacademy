import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Copy, Flame, Gift, Star, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rwq } from "@/lib/rewards.functions";

const copy = (t: string) => { void navigator.clipboard?.writeText(t).then(() => toast.success("Copied")); };

export function Rewards() {
  const q = useQuery(rwq.mine());
  const g = q.data?.gamification, r = q.data?.referral;
  if (q.isLoading) return null;
  if (!g && !r) return <p className="text-sm text-muted-foreground">Nothing here yet.</p>;
  return <div className="space-y-5">
    {g && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[[Star, g.points, "Points"], [Flame, `${g.streak} day${g.streak === 1 ? "" : "s"}`, "Current streak"], [Trophy, g.my_rank ? `#${g.my_rank}` : "–", "Your rank"], [Award, g.lessons, "Lessons completed"]].map(([I, v, l], i) => {
          const Icon = I as typeof Star; return <div key={i} className="st-card p-4"><Icon className="h-5 w-5 text-primary" /><p className="mt-2 text-2xl font-bold">{String(v)}</p><p className="text-xs text-muted-foreground">{String(l)}</p></div>;
        })}
      </div>
      <section className="st-card p-5"><h2 className="mb-3 font-semibold">Badges</h2>
        <div className="flex flex-wrap gap-2">{g.badges.map((b) => <span key={b.key} className={`rounded-full border px-3 py-1 text-xs ${b.earned ? "border-primary/50 bg-primary-soft text-primary" : "border-border text-muted-foreground opacity-60"}`}>{b.earned ? "🏅 " : "🔒 "}{b.label}</span>)}</div>
        <p className="mt-3 text-xs text-muted-foreground">10 points per lesson · 50 per passed exam · 100 per certificate · 5 per live class. Study a little every day to grow your streak (best: {g.best_streak}).</p></section>
      <section className="st-card p-5"><h2 className="mb-3 font-semibold">Leaderboard</h2>
        {g.leaderboard.length ? g.leaderboard.map((r2, i) => <div key={i} className={`flex items-center justify-between border-b border-border py-2 text-sm ${r2.me ? "font-semibold text-primary" : ""}`}><span>{i + 1}. {r2.name}{r2.me ? " (you)" : ""}</span><span>{r2.points} pts</span></div>) : <p className="text-sm text-muted-foreground">Complete a lesson to appear here.</p>}</section>
    </>}
    {r && <section className="st-card space-y-3 p-5"><h2 className="flex items-center gap-2 font-semibold"><Gift className="h-5 w-5 text-primary" />Invite friends, earn ৳{r.reward}</h2>
      <p className="text-sm text-muted-foreground">When a friend joins with your link and buys their first course, you get a ৳{r.reward} coupon.</p>
      <div className="flex flex-wrap items-center gap-2"><code className="rounded bg-muted px-3 py-2 text-sm">{r.link}</code><Button size="sm" variant="outline" onClick={() => copy(r.link)}><Copy className="h-4 w-4" />Copy link</Button></div>
      <p className="text-xs text-muted-foreground">{r.joined} friend(s) joined with your code {r.code}.</p>
      {r.rewards.map((x) => <div key={x.code} className="flex items-center justify-between border-t border-border pt-2 text-sm"><span>Coupon <b>{x.code}</b> · ৳{x.amount}</span><span className="text-xs text-muted-foreground">{x.used ? "used" : "ready to use at checkout"}</span></div>)}
    </section>}
  </div>;
}
