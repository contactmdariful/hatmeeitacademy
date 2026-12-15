import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signUpSchema, parseIdentifier } from "./validation";
import { createPublicServerClient } from "./server/public-client";
import { accessType, dashboardPath, portalAllowed } from "./access-rules";

const GENERIC_LOGIN_ERROR = "Incorrect login details. Please check and try again.";
const GENERIC_SIGNUP_ERROR = "Could not create your account. Please sign in or try again.";

/** Creates an active account immediately (no verification step, per business decision). */
export const registerAccount = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => signUpSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existingPhone } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("phone", data.phone)
      .maybeSingle();
    if (existingPhone) return { ok: false as const, error: GENERIC_SIGNUP_ERROR };

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName, phone: data.phone },
    });
    if (error) {
      return { ok: false as const, error: GENERIC_SIGNUP_ERROR };
    }
    if (created?.user) {
      const { notify, siteOrigin } = await import("./server/comms.server");
      await notify({ template: "welcome", userId: created.user.id, eventKey: `welcome:${created.user.id}`, vars: { url: `${siteOrigin()}/courses` } });
    }
    return { ok: true as const, email: data.email };
  });

/** Signs in with email or phone + password; returns session tokens for the browser client. */
export const signInWithIdentifier = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ identifier: z.string().min(3).max(255), password: z.string().min(1).max(72), portal: z.enum(["student", "admin"]).default("student") }).parse(input),
  )
  .handler(async ({ data }) => {
    const id = parseIdentifier(data.identifier);
    if (!id) return { ok: false as const, error: GENERIC_LOGIN_ERROR };

    let email = id.type === "email" ? id.value : null;
    if (id.type === "phone") {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: row } = await supabaseAdmin.from("profiles").select("email").eq("phone", id.value).maybeSingle();
      email = row?.email ?? null;
    }
    if (!email) return { ok: false as const, error: GENERIC_LOGIN_ERROR };

    const client = createPublicServerClient();
    const { data: auth, error } = await client.auth.signInWithPassword({ email, password: data.password });
    if (error || !auth.session) return { ok: false as const, error: GENERIC_LOGIN_ERROR };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: p }, roles, perms] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name, email, phone, avatar_url, status").eq("id", auth.user.id).maybeSingle(),
      client.rpc("my_roles"),
      client.rpc("my_permissions"),
    ]);
    if (!p || p.status !== "active") { await client.auth.signOut(); return { ok: false as const, error: "This account is unavailable. Please contact the Academy." }; }
    const roleKeys = (roles.data ?? []).map((r) => r.role_key);
    const permissions = (perms.data ?? []).map((x) => x.permission_key);
    const type = accessType(roleKeys);
    if (roles.error || perms.error || !portalAllowed(type, data.portal, permissions)) {
      await client.auth.signOut();
      return { ok: false as const, error: data.portal === "admin" ? "This account cannot use admin sign-in. Students and Mentors should use the main sign-in page." : "Staff and admin accounts must sign in from the admin sign-in page." };
    }

    return {
      ok: true as const,
      access_token: auth.session.access_token,
      refresh_token: auth.session.refresh_token,
      accessType: type,
      destination: dashboardPath(type),
      access: { profile: p, roles: roleKeys, permissions, accessType: type },
    };
  });
