import { rpc } from "@/shims/rpc";

export type WaEvent = { label: string; on: boolean; body: string };
export type WaConfig = { enabled: boolean; otp_reset: boolean; otp_register: boolean; daily_limit: number; events: Record<string, WaEvent> };
export type WaStatus = { running: boolean; state: "offline" | "idle" | "connecting" | "qr" | "connected" | "logged_out"; qr: string | null; phone: string | null };
export type WaMessage = { id: string; kind: string; phone: string; status: string; last_error: string | null; created_at: string };
export type WaOverview = { config: WaConfig; status: WaStatus; messages: WaMessage[] };

const call = <T,>(fn: string, data: unknown = null) => rpc(`lib/whatsapp.functions:${fn}`, data) as Promise<T>;

export const whatsappOverviewQuery = () => ({ queryKey: ["admin", "whatsapp"], queryFn: () => call<WaOverview>("overview") });
export const whatsappPublicQuery = () => ({ queryKey: ["whatsapp-public"], queryFn: () => call<{ otpReset: boolean }>("publicOptions"), staleTime: 60_000 });
export const saveWhatsappSettings = (c: WaConfig) => call<WaConfig>("saveSettings", c);
export const connectWhatsapp = () => call<{ ok: true }>("connect");
export const disconnectWhatsapp = () => call<{ ok: true }>("disconnect");
export const sendWhatsappTest = (phone: string) => call<{ ok: true }>("sendTest", { phone });
export const sendWhatsappNotice = (id: string, text: string) => call<{ ok: true }>("sendNotice", { id, text });
export const requestPhoneReset = (phone: string) => rpc("auth:requestPhoneReset", { phone }) as Promise<{ ok: true }>;
export const resetPasswordWithPhone = (phone: string, code: string, password: string) => rpc("auth:resetPasswordWithPhone", { phone, code, password }) as Promise<{ ok: true; twoFactor?: boolean }>;

export type WaCampaign = { id: string; status: "scheduled" | "running" | "paused" | "done" | "cancelled"; note: string | null; gap: number; startAt: string; total: number; sent: number; failed: number; noWhatsapp: number; waiting: number };
export type WaAudience = { audience: "imported" | "course" | "all"; courseId: string; neverSignedIn: boolean };
export const whatsappBulkQuery = () => ({ queryKey: ["admin", "whatsapp", "bulk"], queryFn: () => call<{ campaign: WaCampaign | null; courses: { id: string; title: string }[] }>("bulkOverview") });
export const whatsappBulkCount = (a: WaAudience) => call<{ count: number }>("bulkCount", a);
export const startWhatsappBulk = (d: WaAudience & { text: string; gap: number; startAt: string | null }) => call<{ campaign: WaCampaign }>("bulkStart", d);
export const controlWhatsappBulk = (id: string, action: "pause" | "resume" | "cancel") => call<{ campaign: WaCampaign }>("bulkControl", { id, action });
