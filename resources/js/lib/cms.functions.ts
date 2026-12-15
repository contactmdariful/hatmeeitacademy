import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildSchema, changesPublication, getResource, validatePolicyPage } from "./cms-config";
import { homeSectionSchema } from "./home-rules";
import { inspectInput, CMS_LIMITS, HOME_LIMITS } from "./input-budget";
import { fetchAll } from "./fetch-all";

type Ctx = { supabase: any; userId: string };

async function can(ctx: Ctx, perm: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: perm });
  return Boolean(data);
}

function resourceOr403(name: string) {
  const def = getResource(name);
  if (!def) throw new Error("Unknown section");
  return def;
}

export const adminList = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ resource: z.string().max(40) }).parse(i))
  .handler(async ({ data, context }) => {
    const def = resourceOr403(data.resource);
    if (!(await can(context, def.perm))) throw new Error("You do not have permission to view this section.");
    const select = def.table === "courses" ? "*, course_mentors(mentor_id)" : "*";
    let rows: any[];
    try {
      rows = await fetchAll((from, to) => (context.supabase as any)
        .from(def.table)
        .select(select)
        .order(def.orderBy.column, { ascending: def.orderBy.ascending })
        .order("id", { ascending: true })
        .range(from, to));
    } catch { throw new Error("Could not load items."); }
    return (rows as any[]).map((r) => {
      if (def.table !== "courses") return r;
      const { course_mentors, ...rest } = r;
      return { ...rest, mentor_ids: (course_mentors ?? []).map((m: any) => m.mentor_id) };
    }) as any[];
  });

export const adminSave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => {
    inspectInput(i, CMS_LIMITS);
    return z.object({ resource: z.string().max(40), id: z.string().uuid().nullable(), values: z.record(z.string(), z.unknown()) }).parse(i);
  })
  .handler(async ({ data, context }) => {
    const def = resourceOr403(data.resource);
    if (!(await can(context, def.perm))) throw new Error("You do not have permission to edit this section.");
    if (!data.id && def.readOnlyCreate) throw new Error("Items here cannot be created manually.");
    const parsed = buildSchema(def).safeParse(data.values);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input");
    const values = { ...(parsed.data as Record<string, unknown>) };
    if (def.table === "pages" && !validatePolicyPage(values)) throw new Error("Set an effective date before publishing this policy.");
    const mentorIds = values["mentor_ids"] as string[] | undefined;
    delete values["mentor_ids"];
    if ("offer_ends_at" in values) {
      const raw = String(values["offer_ends_at"] ?? "").trim();
      if (!raw) values["offer_ends_at"] = null;
      else if (Number.isNaN(Date.parse(raw))) throw new Error("Offer end date must look like 2026-11-30.");
    }

    let before: Record<string, unknown> | null = null;
    if (data.id) {
      const { data: row } = await (context.supabase as any).from(def.table).select("*").eq("id", data.id).maybeSingle();
      if (!row) throw new Error("Item not found.");
      before = row;
    }
    if (changesPublication(def, before, values) && def.publishPerm && !(await can(context, def.publishPerm))) {
      throw new Error("You can save drafts, but you do not have permission to publish or unpublish.");
    }

    if (def.table === "courses") {
      const { data: saved, error } = await context.supabase.rpc("save_course_builder", { _id: data.id as any, _values: values as any, _mentors: mentorIds ?? [] });
      if (error) throw new Error(error.code === "23505" ? "That course address is already used." : error.message.includes("future") ? "Choose a future publication time." : "Could not save course and mentors.");
      return saved as any;
    }

    const q = data.id
      ? (context.supabase as any).from(def.table).update(values).eq("id", data.id)
      : (context.supabase as any).from(def.table).insert(values);
    const { data: row, error } = await q.select("*").single();
    if (error) {
      if (error.code === "23505") throw new Error("That web address (or value) is already used. Choose another.");
      console.error("adminSave", def.table, error);
      throw new Error("Could not save. Please try again.");
    }

    if (def.table === "courses" && mentorIds) {
      await context.supabase.from("course_mentors").delete().eq("course_id", row.id);
      if (mentorIds.length) {
        const { error: me } = await context.supabase
          .from("course_mentors")
          .insert(mentorIds.map((m) => ({ course_id: row.id, mentor_id: m })));
        if (me) throw new Error("Saved, but mentors could not be linked.");
      }
      return { ...row, mentor_ids: mentorIds } as any;
    }
    return row as any;
  });

export const adminDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ resource: z.string().max(40), id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const def = resourceOr403(data.resource);
    if (!(await can(context, def.perm))) throw new Error("You do not have permission.");
    if (def.publishPerm && !(await can(context, def.publishPerm))) throw new Error("Only staff who can publish may delete.");
    const { data: deleted, error } = await (context.supabase as any).from(def.table).delete().eq("id", data.id).select("id").maybeSingle();
    if (error) throw new Error(error.message.includes("Archive it instead") ? "This course has student or financial history. Archive it instead to preserve those records." : "Could not delete. It may be in use elsewhere.");
    if (!deleted) throw new Error("Item not found or deletion is not permitted.");
    return { ok: true };
  });

export const adminPageHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    if (!(await can(context, "cms.edit"))) throw new Error("You do not have permission to view history.");
    const { data: rows, error } = await context.supabase.from("page_versions").select("id, version, snapshot, created_at").eq("page_id", data.id).order("version", { ascending: false }).limit(100);
    if (error) throw new Error("Could not load version history.");
    return rows;
  });

export const listMedia = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await can(context, "cms.edit")) && !(await can(context, "courses.update"))) throw new Error("No permission.");
    const { mediaObjects } = await import('./media-storage.server');
    const files = await mediaObjects(context.supabase.storage.from('media'));
    return files.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
      .map(f => ({ name: f.name, url: `/media/uploads/${f.name}`, size: f.metadata?.size ?? 0, created_at: f.created_at ?? '' }));
  });

export const deleteMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ name: z.string().regex(/^[\w.-]+$/) }).parse(i))
  .handler(async ({ data, context }) => {
    if (!(await can(context, "cms.edit"))) throw new Error("No permission.");
    const { error } = await context.supabase.storage.from("media").remove([`uploads/${data.name}`]);
    if (error) throw new Error("Could not delete file.");
    return { ok: true };
  });

// ---- Homepage sections ----
export const adminHomeSections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await can(context, "cms.edit"))) throw new Error("You do not have permission for this action.");
    const { data, error } = await context.supabase.from("home_sections").select("*").order("sort_order");
    if (error) throw new Error("Could not load homepage sections");
    return (data ?? []) as any[];
  });

export const saveHomeSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => {inspectInput(i, HOME_LIMITS);return homeSectionSchema.parse(i);})
  .handler(async ({ data, context }) => {
    if (!(await can(context, "cms.edit"))) throw new Error("You do not have permission for this action.");
    const { key, ...values } = data;
    const { data: row, error } = await context.supabase.from("home_sections")
      .update({ ...values, image_url: values.image_url || null, updated_by: context.userId }).eq("key", key).select().single();
    if (error) throw new Error("Could not save section");
    return row;
  });
