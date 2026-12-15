import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { rwq, saveStudentRules, type StudentRules } from "@/lib/rewards.functions";

export const Route = createFileRoute("/_authenticated/admin/student-rules")({
  head: () => seoHead({ title: "Student rules", description: "Device limit, referral and rewards.", path: "/admin/student-rules", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(rwq.rules()),
  component: Page,
});

function Page() {
  const { data } = useSuspenseQuery(rwq.rules());
  const qc = useQueryClient();
  const [s, setS] = useState<StudentRules>(data);
  useEffect(() => setS(data), [data]);
  const m = useMutation({ mutationFn: () => saveStudentRules(s), onSuccess: () => { toast.success("Saved"); void qc.invalidateQueries({ queryKey: ["admin", "student-rules"] }); void qc.invalidateQueries({ queryKey: ["me", "rewards"] }); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="mx-auto max-w-3xl space-y-5">
    <SettingsHeader title="Student rules" description="Protect paid content from account sharing, and motivate students." />
    <Section title="Device limit" description="When a student signs in on more devices than allowed, the oldest device is signed out. 0 = no limit. Applies to students only.">
      <div className="max-w-[180px] space-y-1"><Label>Devices at once</Label><Input type="number" min={0} max={10} value={s.device_limit} onChange={(e) => setS({ ...s, device_limit: Number(e.target.value) })} /></div>
    </Section>
    <Section title="Referral program" description="A student shares their link; when the friend buys their first course, the student gets a one-time coupon.">
      <label className="flex items-center gap-2 text-sm"><Switch checked={s.referral_enabled} onCheckedChange={(v) => setS({ ...s, referral_enabled: v })} />Turn on referrals</label>
      <div className="mt-3 max-w-[220px] space-y-1"><Label>Reward coupon value (৳)</Label><Input type="number" min={10} value={s.referral_reward} onChange={(e) => setS({ ...s, referral_reward: Number(e.target.value) })} /></div>
    </Section>
    <Section title="Points, streaks & leaderboard" description="Shown on each student's Rewards page. Leaderboard shows first names only.">
      <label className="flex items-center gap-2 text-sm"><Switch checked={s.gamification} onCheckedChange={(v) => setS({ ...s, gamification: v })} />Turn on</label>
    </Section>
    <Button disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
  </div>;
}
