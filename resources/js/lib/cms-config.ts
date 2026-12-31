import { z } from "zod";
import { boundedTags } from "./input-budget";
import { validImageRef } from "./fetch-all";
import { isPolicySlug } from "./policy-rules";
import { aboutContentSchema } from "./about-page";
import { safeRedirectPath } from "./redirect-rules";

export type FieldType = "text" | "textarea" | "markdown" | "number" | "select" | "relation" | "switch" | "image" | "mentors" | "slug" | "date" | "datetime" | "tags" | "about-content";

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  relation?: string;
  hint?: string;
  max?: number;
}

export interface ResourceDef {
  label: string;
  singular: string;
  table: string;
  perm: string;
  publishPerm?: string;
  statusField?: string;
  titleField: string;
  columns: string[];
  orderBy: { column: string; ascending: boolean };
  fields: FieldDef[];
  readOnlyCreate?: boolean;
  publicPath?: (row: Record<string, unknown>) => string | null;
}

const seo: FieldDef[] = [
  { key: "seo_title", label: "SEO title", type: "text", max: 70, hint: "Shown in Google results. Leave empty to use the title." },
  { key: "seo_description", label: "SEO description", type: "textarea", max: 170 },
];

export const RESOURCES = {
  courses: {
    label: "Courses", singular: "course", table: "courses", perm: "courses.update", publishPerm: "courses.publish",
    statusField: "status", titleField: "title", columns: ["title", "status", "price", "delivery"],
    orderBy: { column: "created_at", ascending: false },
    publicPath: (r) => `/courses/${r["slug"]}`,
    fields: [
      { key: "title", label: "Title", type: "text", required: true, max: 200 },
      { key: "slug", label: "Web address (slug)", type: "slug", required: true },
      { key: "subtitle", label: "Short summary", type: "textarea", max: 300 },
      { key: "tags", label: "Tags (comma separated)", type: "tags" },
      { key: "category_id", label: "Category", type: "relation", relation: "course_categories" },
      { key: "cover_url", label: "Cover image", type: "image" },
      { key: "preview_video_url", label: "Preview video link", type: "text", max: 500, hint: "YouTube, Vimeo or video file link shown on the course page." },
      { key: "description", label: "Full description", type: "markdown" },
      { key: "outcomes", label: "What students will learn", type: "textarea", hint: "One point per line." },
      { key: "audience", label: "Who this course is for", type: "textarea", hint: "One point per line." },
      { key: "requirements", label: "Requirements", type: "textarea", hint: "One point per line." },
      { key: "offer_label", label: "Offer badge", type: "text", max: 60, hint: "e.g. Early bird offer. Leave empty for none." },
      { key: "offer_ends_at", label: "Offer ends (date)", type: "text", hint: "শুধু তারিখ লিখুন, যেমন 2026-12-31। ওই দিন রাত ১১:৫৯ (বাংলাদেশ সময়) পর্যন্ত টাইমার চলবে।" },
      { key: "level", label: "Level", type: "select", options: ["beginner", "intermediate", "advanced", "all"] },
      { key: "delivery", label: "Delivery", type: "select", options: ["recorded", "live", "hybrid"] },
      { key: "price", label: "Price (BDT)", type: "number", required: true },
      { key: "sale_price", label: "Sale price (BDT)", type: "number", hint: "Optional discounted price." },
      { key: "access_days", label: "Access length (days)", type: "number", hint: "Leave empty for lifetime access." },
      { key: "duration_text", label: "Duration", type: "text", hint: "e.g. 8 weeks, 24 lessons" },
      { key: "mentor_ids", label: "Mentors", type: "mentors" },
      { key: "enrollment_closed", label: "এনরোলমেন্ট বন্ধ রাখুন (নতুন কেউ ভর্তি হতে পারবে না)", type: "switch" },
      { key: "enrollment_closed_note", label: "বন্ধ থাকলে কোর্স পেজে যা দেখাবে", type: "text", max: 300, hint: "ফাঁকা রাখলে ডিফল্ট লেখা দেখাবে: এই কোর্সের এনরোলমেন্ট আপাতত বন্ধ রয়েছে।" },
      { key: "is_featured", label: "Feature on home page", type: "switch" },
      { key: "status", label: "Status", type: "select", options: ["draft", "review", "published", "scheduled", "unpublished", "archived"] },
      { key: "scheduled_at", label: "Publication time (your local timezone)", type: "datetime" },
      ...seo,
    ],
  },
  course_categories: {
    label: "Course categories", singular: "category", table: "course_categories", perm: "courses.update",
    titleField: "name", columns: ["name", "slug", "sort_order"], orderBy: { column: "sort_order", ascending: true },
    publicPath: (r) => `/categories/${r["slug"]}`,
    fields: [
      { key: "name", label: "Name", type: "text", required: true, max: 120 },
      { key: "slug", label: "Web address (slug)", type: "slug", required: true },
      { key: "description", label: "Description", type: "textarea", max: 500 },
      { key: "sort_order", label: "Order", type: "number" },
    ],
  },
  mentors: {
    label: "Mentors", singular: "mentor", table: "mentors", perm: "mentors.manage",
    titleField: "name", columns: ["name", "headline", "is_published"], orderBy: { column: "sort_order", ascending: true },
    publicPath: (r) => (r["is_published"] ? `/mentors/${r["slug"]}` : null),
    fields: [
      { key: "name", label: "Name", type: "text", required: true, max: 120 },
      { key: "slug", label: "Web address (slug)", type: "slug", required: true },
      { key: "headline", label: "Headline", type: "text", max: 160, hint: "e.g. Digital Marketing Specialist" },
      { key: "photo_url", label: "Photo", type: "image" },
      { key: "expertise", label: "Expertise", type: "text", max: 300, hint: "Comma separated" },
      { key: "bio", label: "Biography", type: "markdown" },
      { key: "sort_order", label: "Order", type: "number" },
      { key: "is_published", label: "Show on website", type: "switch" },
    ],
  },
  pages: {
    label: "Pages", singular: "page", table: "pages", perm: "cms.edit", publishPerm: "cms.publish",
    statusField: "status", titleField: "title", columns: ["title", "slug", "status", "effective_date"], orderBy: { column: "title", ascending: true },
    publicPath: (r) => `/${r["slug"]}`,
    fields: [
      { key: "title", label: "Title", type: "text", required: true, max: 200 },
      { key: "slug", label: "Web address (slug)", type: "slug", required: true },
      { key: "body", label: "Content", type: "markdown" },
      { key: "about_content", label: "About page sections", type: "about-content" },
      { key: "effective_date", label: "Effective date", type: "date" },
      { key: "status", label: "Status", type: "select", options: ["draft", "published", "archived"] },
      { key: "og_image_url", label: "Share image", type: "image" },
      ...seo,
    ],
  },
  blog_posts: {
    label: "Blog posts", singular: "post", table: "blog_posts", perm: "cms.edit", publishPerm: "cms.publish",
    statusField: "status", titleField: "title", columns: ["title", "status", "published_at"], orderBy: { column: "created_at", ascending: false },
    publicPath: (r) => `/blog/${r["slug"]}`,
    fields: [
      { key: "title", label: "Title", type: "text", required: true, max: 200 },
      { key: "slug", label: "Web address (slug)", type: "slug", required: true },
      { key: "excerpt", label: "Excerpt", type: "textarea", max: 400 },
      { key: "category_id", label: "Category", type: "relation", relation: "blog_categories" },
      { key: "cover_url", label: "Cover image", type: "image" },
      { key: "author_name", label: "Author", type: "text", max: 120 },
      { key: "body", label: "Article", type: "markdown" },
      { key: "status", label: "Status", type: "select", options: ["draft", "published", "archived"] },
      ...seo,
    ],
  },
  blog_categories: {
    label: "Blog categories", singular: "category", table: "blog_categories", perm: "cms.edit",
    titleField: "name", columns: ["name", "slug"], orderBy: { column: "name", ascending: true },
    publicPath: (r) => `/blog/category/${r["slug"]}`,
    fields: [
      { key: "name", label: "Name", type: "text", required: true, max: 120 },
      { key: "slug", label: "Web address (slug)", type: "slug", required: true },
    ],
  },
  nav_items: {
    label: "Navigation", singular: "link", table: "nav_items", perm: "cms.edit",
    titleField: "label", columns: ["location", "label", "url", "sort_order", "is_active"], orderBy: { column: "sort_order", ascending: true },
    fields: [
      { key: "location", label: "Where", type: "select", options: ["header", "footer_explore", "footer_support", "footer_policies"], required: true, hint: "Header menu, or one of the three footer columns." },
      { key: "label", label: "Label", type: "text", required: true, max: 60 },
      { key: "url", label: "Link", type: "text", required: true, max: 300, hint: "e.g. /courses or https://…" },
      { key: "sort_order", label: "Order", type: "number" },
      { key: "is_active", label: "Visible", type: "switch" },
    ],
  },
  testimonials: {
    label: "Reviews & stories", singular: "review", table: "testimonials", perm: "cms.edit",
    titleField: "name", columns: ["name", "kind", "course_name", "is_featured", "is_published"], orderBy: { column: "sort_order", ascending: true },
    fields: [
      { key: "kind", label: "Type", type: "select", options: ["text", "video"], required: true, hint: "Written review or video story." },
      { key: "name", label: "Student name", type: "text", required: true, max: 120 },
      { key: "course_name", label: "Course", type: "text", max: 200 },
      { key: "quote", label: "Review / short testimonial", type: "textarea", max: 600, hint: "Only real, approved student words." },
      { key: "photo_url", label: "Student photo", type: "image" },
      { key: "video_url", label: "Video link", type: "text", max: 500, hint: "YouTube, Vimeo or an uploaded video link (video stories only)." },
      { key: "thumbnail_url", label: "Video thumbnail", type: "image" },
      { key: "is_featured", label: "Feature on home page", type: "switch" },
      { key: "sort_order", label: "Order", type: "number" },
      { key: "is_published", label: "Published", type: "switch" },
    ],
  },
  faqs: {
    label: "FAQs", singular: "FAQ", table: "faqs", perm: "cms.edit",
    titleField: "question", columns: ["question", "sort_order", "is_published"], orderBy: { column: "sort_order", ascending: true },
    fields: [
      { key: "question", label: "Question", type: "text", required: true, max: 300 },
      { key: "answer", label: "Answer", type: "markdown", required: true },
      { key: "sort_order", label: "Order", type: "number" },
      { key: "is_published", label: "Visible", type: "switch" },
    ],
  },
  redirects: {
    label: "Redirects", singular: "redirect", table: "redirects", perm: "seo.manage",
    titleField: "from_path", columns: ["from_path", "to_path"], orderBy: { column: "from_path", ascending: true },
    fields: [
      { key: "from_path", label: "Old address", type: "text", required: true, max: 300, hint: "Starts with /, e.g. /old-page" },
      { key: "to_path", label: "New address", type: "text", required: true, max: 300 },
    ],
  },
  contact_messages: {
    label: "Contact messages", singular: "message", table: "contact_messages", perm: "support.view", readOnlyCreate: true,
    titleField: "name", columns: ["name", "email", "category", "status", "created_at"], orderBy: { column: "created_at", ascending: false },
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "email", label: "Email", type: "text", required: true },
      { key: "phone", label: "Phone", type: "text" },
      { key: "category", label: "Inquiry category", type: "select", options: ["general", "courses", "enrollment", "payments", "membership", "technical"] },
      { key: "message", label: "Message", type: "textarea", required: true, max: 3000 },
      { key: "status", label: "Status", type: "select", options: ["new", "read", "closed"] },
    ],
  },
  membership_plans: {
    label: "Membership plans", singular: "plan", table: "membership_plans", perm: "memberships.manage",
    titleField: "name", columns: ["name", "period", "price", "is_published"], orderBy: { column: "sort_order", ascending: true },
    publicPath: (r) => (r["is_published"] ? `/membership/${r["slug"]}` : null),
    fields: [
      { key: "name", label: "Plan name", type: "text", required: true, max: 120 },
      { key: "slug", label: "Web address", type: "slug", required: true },
      { key: "summary", label: "Short summary", type: "textarea", max: 300 },
      { key: "description", label: "What's included", type: "markdown" },
      { key: "period", label: "Billing period", type: "select", options: ["monthly", "six_monthly", "yearly"], required: true },
      { key: "price", label: "Price (BDT)", type: "number", required: true },
      { key: "ticket_limit", label: "Support tickets per period", type: "number", hint: "Leave empty for unlimited" },
      { key: "response_hours", label: "First response within (hours)", type: "number", required: true },
      { key: "sort_order", label: "Order", type: "number" },
      { key: "is_published", label: "Visible", type: "switch" },
    ],
  },
} satisfies Record<string, ResourceDef>;

export type ResourceName = keyof typeof RESOURCES;
export const RESOURCE_NAMES = Object.keys(RESOURCES) as ResourceName[];
export const getResource = (name: string): ResourceDef | null =>
  (RESOURCES as Record<string, ResourceDef>)[name] ?? null;

const slugRe = /^[a-z0-9\u0980-\u09FF]+(?:-[a-z0-9\u0980-\u09FF]+)*$/;
export const RESERVED_PAGE_SLUGS = ["courses", "bundles", "checkout", "learn", "orders", "settings", "mentor", "membership", "mentors", "blog", "faq", "contact", "search", "auth", "admin", "dashboard", "categories", "media", "sitemap.xml", "robots.txt", "forgot-password", "reset-password"];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0980-\u09FF\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Builds the validation schema for a resource form (used in browser AND server). */
export function buildSchema(def: ResourceDef) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of def.fields) {
    let s: z.ZodType;
    switch (f.type) {
      case "tags":
        s = z.preprocess(boundedTags, z.array(z.string().trim().min(1).max(60)).max(30)).transform((v) => [...new Set(v)]);
        break;
      case "datetime":
        s = z.preprocess((v) => v === "" || v == null ? null : v, z.string().datetime({ offset: true }).nullable());
        break;
      case "about-content":
        s = z.preprocess((value) => value === "" || value === undefined ? null : value, aboutContentSchema.nullable());
        break;
      case "date":
        s = z.preprocess((v) => v === "" || v == null ? null : v, z.string().date("Enter a valid date").nullable());
        break;
      case "number":
        s = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().min(0).max(100_000_000).nullable());
        if (f.required) s = s.refine((v) => v !== null, "Required");
        else if (f.key === "sort_order") s = s.transform((v) => (v === null ? 0 : v));
        break;
      case "switch":
        s = z.boolean().default(false);
        break;
      case "select":
        s = z.enum(f.options as [string, ...string[]]);
        break;
      case "relation":
        s = z.preprocess((v) => (v === "" || v === "none" || v === undefined ? null : v), z.string().uuid().nullable());
        break;
      case "mentors":
        s = z.array(z.string().uuid()).max(20).default([]);
        break;
      case "image":
        s = z.preprocess(
          (v) => (v === "" || v === undefined ? null : v),
          z.string().trim().max(500).refine(validImageRef, "Upload an image or paste an https:// link").nullable(),
        );
        break;
      case "slug":
        s = z.string().trim().toLowerCase().min(1, "Required").max(120).regex(slugRe, "Use lowercase letters, numbers and dashes only");
        if (def.table === "pages") s = s.refine((v) => typeof v === "string" && !RESERVED_PAGE_SLUGS.includes(v), "This address is reserved");
        break;
      default: {
        const text = z.string().trim().max(f.max ?? (f.type === "markdown" ? 100_000 : 2000));
        s = f.required ? text.min(1, "Required") : text.default("");
        break;
      }
    }
    shape[f.key] = s;
  }
  let schema = z.object(shape);
  if (def.table === "redirects") {
    schema = schema.refine((v) => safeRedirectPath(v["from_path"]) && safeRedirectPath(v["to_path"]) && v["from_path"] !== v["to_path"], {
      message: "Both addresses must be distinct Hatmee paths starting with /",
      path: ["from_path"],
    });
  }
  if (def.table === "courses") {
    schema = schema.refine((v) => v["access_days"] == null || (Number.isInteger(v["access_days"]) && Number(v["access_days"]) > 0), { message: "Enter a positive whole number of access days", path: ["access_days"] }).refine((v) => v["status"] !== "scheduled" || (v["scheduled_at"] && Date.parse(String(v["scheduled_at"])) > Date.now()), { message: "Choose a future publication time", path: ["scheduled_at"] }).refine((v) => v["sale_price"] == null || Number(v["sale_price"]) < Number(v["price"]), {
      message: "Sale price must be lower than the price",
      path: ["sale_price"],
    });
  }
  return schema;
}

export function validatePolicyPage(values: Record<string, unknown>) {
  return !isPolicySlug(values["slug"]) || values["status"] !== "published" || !!values["effective_date"];
}

/** Whether a save changes public visibility (needs the publish permission). */
export function changesPublication(def: ResourceDef, before: Record<string, unknown> | null, after: Record<string, unknown>): boolean {
  if (def.table === "courses") return [before?.["status"], after["status"]].some((s) => s === "published" || s === "scheduled");
  if (def.table === "pages" || def.table === "blog_posts") return before?.["status"] === "published" || after["status"] === "published";
  if (!def.statusField || !def.publishPerm) return false;
  const was = before?.[def.statusField] === "published";
  const now = after[def.statusField] === "published";
  return was !== now;
}
