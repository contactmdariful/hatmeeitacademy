import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Two-step sign-in and database backups. Handlers: app/Rpc/Handlers/SecurityHandlers.php. */
export type TwoFactorStatus = { enabled: boolean; confirmed_at: string | null; recovery_left: number };
export type BackupFile = { name: string; size: number; created_at: string };

const id = (fn: string) => `lib/security.functions:${fn}`;
export const twoFactorStatus = () => rpc<TwoFactorStatus>(id("twoFactorStatus"));
export const twoFactorSetup = () => rpc<{ secret: string; uri: string }>(id("twoFactorSetup"));
export const twoFactorEnable = (code: string) => rpc<{ ok: true; recovery_codes: string[] }>(id("twoFactorEnable"), { code });
export const twoFactorDisable = (password: string) => rpc<{ ok: true }>(id("twoFactorDisable"), { password });
export const listBackups = () => rpc<{ backups: BackupFile[]; keep: number }>(id("listBackups"));
export const createBackup = () => rpc<{ name: string; size: number }>(id("createBackup"));

export const twoFactorQuery = () => queryOptions({ queryKey: ["me", "two-factor"], queryFn: twoFactorStatus });
export const backupsQuery = () => queryOptions({ queryKey: ["admin", "backups"], queryFn: listBackups, retry: false });

export const impersonateStart = (userId: string) => rpc<{ ok: true }>("lib/security.functions:impersonateStart", { userId });
export const impersonateStop = () => rpc<{ ok: true }>("lib/security.functions:impersonateStop", {});
