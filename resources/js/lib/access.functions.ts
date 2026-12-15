import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { profileUpdateSchema } from "./validation";
import { queryKeys } from "./query-keys";
import { accessType } from "./access-rules";

export const getMyAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, roles, perms] = await Promise.all([
      context.supabase.from("profiles").select("id, full_name, email, phone, avatar_url, status").eq("id", context.userId).single(),
      context.supabase.rpc("my_roles"),
      context.supabase.rpc("my_permissions"),
    ]);
    if (profile.error || roles.error || perms.error || profile.data.status !== "active") throw new Error("This account is unavailable.");
    return {
      profile: profile.data,
      roles: (roles.data ?? []).map((r) => r.role_key),
      permissions: (perms.data ?? []).map((p) => p.permission_key),
      accessType: accessType((roles.data ?? []).map((r) => r.role_key)),
    };
  });

// Page guards reuse this for a minute instead of a server round trip on every click;
// the server re-checks access on every protected call, and any save invalidates it.
export const MY_ACCESS_STALE_MS = 60_000;
export const myAccessQuery = () => queryOptions({ queryKey: queryKeys.myAccess, queryFn: () => getMyAccess(), staleTime: MY_ACCESS_STALE_MS, refetchInterval: 2 * MY_ACCESS_STALE_MS, refetchIntervalInBackground: false });

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => profileUpdateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("profiles")
      .update({ full_name: data.fullName, phone: data.phone })
      .eq("id", context.userId)
      .select("id, full_name, email, phone, avatar_url, status")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error("This phone number is already used by another account.");
      throw new Error("Could not update your profile.");
    }
    return row;
  });

async function requirePermission(ctx: { supabase: any; userId: string }, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  if (!data) throw new Error("You do not have permission for this action.");
}
export const listMentorAccounts = createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  await requirePermission(context,"mentors.manage");
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:roles}=await supabaseAdmin.from("user_roles").select("user_id,roles!inner(key)").eq("roles.key","mentor");
  const ids=(roles??[]).map(r=>r.user_id);
  if(!ids.length)return [];
  const {data,error}=await supabaseAdmin.from("profiles").select("id,full_name,email").in("id",ids).eq("status","active");
  if(error)throw new Error("Could not load Mentor accounts.");return data??[];
});
export const linkMentorAccount=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({mentorId:z.string().uuid(),userId:z.string().uuid()}).parse(i)).handler(async({data,context})=>{
  await requirePermission(context,"mentors.manage");
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:type}=await supabaseAdmin.rpc("account_access_type",{_user_id:data.userId});
  if(type!=="mentor")throw new Error("Only an authorized Mentor account can be linked.");
  const {data:row,error}=await supabaseAdmin.from("mentors").update({user_id:data.userId}).eq("id",data.mentorId).select("id,user_id").single();
  if(error)throw new Error(error.message);
  await supabaseAdmin.from("audit_logs").insert({actor_id:context.userId,action:"mentor.account.link",entity_type:"mentor",entity_id:data.mentorId,details:{user_id:data.userId}});return row;
});

export const getRoleMatrix = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "dashboard.view");
    const [roles, perms, rp] = await Promise.all([
      context.supabase.from("roles").select("id, key, name, description").order("created_at"),
      context.supabase.from("permissions").select("key, module, description").order("module"),
      context.supabase.from("role_permissions").select("role_id, permission_key"),
    ]);
    return { roles: roles.data ?? [], permissions: perms.data ?? [], rolePermissions: rp.data ?? [] };
  });

export const listUsersWithRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "staff.permissions.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [profiles, ur] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name, email, phone, status, created_at").order("created_at", { ascending: false }).limit(200),
      supabaseAdmin.from("user_roles").select("user_id, roles(key, name)"),
    ]);
    const map = new Map<string, { key: string; name: string }[]>();
    for (const r of (ur.data ?? []) as any[]) {
      if (!r.roles) continue;
      map.set(r.user_id, [...(map.get(r.user_id) ?? []), r.roles]);
    }
    return (profiles.data ?? []).map((p) => ({ ...p, roles: map.get(p.id) ?? [] }));
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().uuid(), roleKey: z.string().min(2).max(40), grant: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePermission(context, "staff.permissions.manage");
    if (data.userId === context.userId && data.roleKey === "super_admin" && !data.grant)
      throw new Error("You cannot remove your own Super Admin role.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.rpc("change_account_role", { _user_id: data.userId, _role_key: data.roleKey, _grant: data.grant, _actor_id: context.userId });
    if (error) throw new Error(error.message);
    return row;
  });

export const listAuditLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "audit_logs.view");
    const { data } = await context.supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity_type, entity_id, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    return data ?? [];
  });
