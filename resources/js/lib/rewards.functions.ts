import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Student rules, referral, points/streaks, error log. Handlers: app/Rpc/Handlers/RewardsHandlers.php. */
const id = (fn: string) => `lib/rewards.functions:${fn}`;
export type StudentRules = { device_limit: number; referral_enabled: boolean; referral_reward: number; gamification: boolean };
export type MyRewards = {
  referral: null | { code: string; link: string; reward: number; joined: number; rewards: { code: string; amount: number; created_at: string; used: boolean }[] };
  gamification: null | {
    points: number; streak: number; best_streak: number; lessons: number; my_rank: number | null;
    badges: { key: string; label: string; earned: boolean }[]; leaderboard: { name: string; points: number; me: boolean }[];
  };
};
export type ErrorLog = { id: number; message: string; where_at: string; occurrences: number; first_at: string; last_at: string; resolved: number };
export const saveStudentRules = (d: StudentRules) => rpc<StudentRules>(id("saveStudentRules"), d);
export const resolveError = (errId: number) => rpc<{ ok: true }>(id("resolveError"), { id: errId });
export const rwq = {
  mine: () => queryOptions({ queryKey: ["me", "rewards"], queryFn: () => rpc<MyRewards>(id("myRewards")) }),
  rules: () => queryOptions({ queryKey: ["admin", "student-rules"], queryFn: () => rpc<StudentRules>(id("studentRules")) }),
  errors: () => queryOptions({ queryKey: ["admin", "errors"], queryFn: () => rpc<ErrorLog[]>(id("errorLogs")) }),
};
