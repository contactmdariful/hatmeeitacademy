import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Admin → Email & SMS campaigns. Handlers live in app/Rpc/Handlers/CampaignHandlers.php. */
const body = z.object({
  audience: z.string().max(60), name: z.string().max(200).optional(),
  sendEmail: z.boolean(), sendSms: z.boolean(),
  emailSubject: z.string().max(300).optional(), emailBody: z.string().max(20000).optional(), smsBody: z.string().max(640).optional(),
  testEmail: z.string().max(200).optional(), testPhone: z.string().max(20).optional(), confirm: z.boolean().optional(),
});
export type CampaignInput = z.infer<typeof body>;
export type CampaignOverview = {
  audiences: { key: string; label: string; total: number; email: number; sms: number }[];
  campaigns: { id: string; name: string; audience: string; created_at: string; stats: Record<"email" | "sms", Record<"sent" | "queued" | "failed" | "skipped", number>>; recipients: { email: number; sms: number } }[];
  providers: { email: boolean; sms: boolean }; emailHourlyCap: number;
};
export type CampaignPreview = { recipients: { total: number; email: number; sms: number }; emailHtml: string | null; smsText: string | null; smsSegments: number; smsUnicode: boolean; estimate: { emailMinutes: number; smsCredits: number } };

export const campaignOverview = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async (): Promise<CampaignOverview> => { throw new Error("server only"); });
export const campaignPreview = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => body.parse(d)).handler(async (): Promise<CampaignPreview> => { throw new Error("server only"); });
export const campaignTest = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => body.parse(d)).handler(async (): Promise<{ email?: string; sms?: string }> => { throw new Error("server only"); });
export const campaignSend = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => body.parse(d)).handler(async (): Promise<{ id: string; queued: { email: number; sms: number } }> => { throw new Error("server only"); });
export const smsBalance = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async (): Promise<{ balance: string }> => { throw new Error("server only"); });

export const campaignQuery = () => queryOptions({ queryKey: ["admin", "campaigns"], queryFn: () => campaignOverview(), refetchInterval: 15000 });
