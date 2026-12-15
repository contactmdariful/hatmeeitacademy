import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createPublicServerClient } from "./server/public-client";
import { changePasswordSchema } from "./account-rules";
export { changePasswordSchema } from "./account-rules";

export const getAccountStatus = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.auth.getUser();
  if (error || !data.user) throw new Error("Could not load your account.");
  return { email: data.user.email ?? "", emailConfirmed: !!data.user.email_confirmed_at, phoneConfirmed: !!data.user.phone_confirmed_at };
});
export const accountQuery = () => queryOptions({ queryKey: ["me", "account"], queryFn: () => getAccountStatus() });

export const changeMyPassword = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => changePasswordSchema.parse(i)).handler(async ({ data, context }) => {
    const { data: auth } = await context.supabase.auth.getUser();
    if (!auth.user?.email) throw new Error("Could not verify your account.");
    const client = createPublicServerClient();
    const { error: loginError } = await client.auth.signInWithPassword({ email: auth.user.email, password: data.currentPassword });
    if (loginError) throw new Error("Current password is incorrect.");
    const { data: updated, error } = await context.supabase.auth.updateUser({ password: data.password, current_password: data.currentPassword });
    await client.auth.signOut({ scope: "local" });
    if (error || !updated.user) throw new Error("Could not update your password.");
    return { id: updated.user.id, updatedAt: updated.user.updated_at };
  });