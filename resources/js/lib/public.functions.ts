import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { createPublicServerClient } from "./server/public-client";
import { groupOutline, type OutlineSection } from "./lms-rules";
import { contactSchema } from "./contact-rules";
import { HOME_LIMITS, selectHomeCourses } from "./home-payload-rules";
import { safeRedirectPath } from "./redirect-rules";
import { previewResult } from "./public-preview-rules";
export { contactSchema } from "./contact-rules";

const COURSE_CARD = "id, title, slug, subtitle, cover_url, price, sale_price, level, delivery, duration_text, access_days, is_featured, offer_label, offer_ends_at, category:course_categories(name, slug), course_mentors(mentor:mentors(name))";

export const listCourses = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ category: z.string().max(120).optional(), featured: z.boolean().optional() }).parse(i ?? {}))
  .handler(async ({ data }) => {
    const db = createPublicServerClient();
    let categoryId: string | null = null;
    let category: { name: string; slug: string; description: string } | null = null;
    if (data.category) {
      const { data: c } = await db.from("course_categories").select("id, name, slug, description").eq("slug", data.category).maybeSingle();
      if (!c) return { category: null, courses: [], notFound: true };
      categoryId = c.id;
      category = { name: c.name, slug: c.slug, description: c.description };
    }
    let q = db.from("courses").select(COURSE_CARD).eq("status", "published").order("published_at", { ascending: false }).limit(100);
    if (categoryId) q = q.eq("category_id", categoryId);
    if (data.featured) q = q.eq("is_featured", true);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load courses");
    return { category, courses: rows ?? [], notFound: false };
  });

export const listCategories = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("course_categories").select("id, name, slug, description").order("sort_order");
  return data ?? [];
});

export const getCourse = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().max(120) }).parse(i))
  .handler(async ({ data }) => {
    const db = createPublicServerClient();
    const { data: c, error: ce } = await db
      .from("courses")
      .select(`${COURSE_CARD.replace(", course_mentors(mentor:mentors(name))", "")}, tags, description, seo_title, seo_description, preview_video_url, outcomes, requirements, audience, course_mentors(mentor:mentors(name, slug, headline, photo_url))`)
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    if (ce) console.error("getCourse", ce.message);
    if (!c) return null;
    const { data: outline } = await db.rpc("course_outline", { _course_id: (c as any).id });
    const { course_mentors, ...rest } = c as any;
    return { ...rest, outline: groupOutline(outline ?? []), mentors: (course_mentors ?? []).map((m: any) => m.mentor).filter(Boolean) } as typeof rest & {
      outline: OutlineSection[];
      mentors: { name: string; slug: string; headline: string; photo_url: string | null }[];
    };
  });

export const listMentors = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient()
    .from("mentors")
    .select("id, name, slug, headline, photo_url, expertise")
    .eq("is_published", true)
    .order("sort_order");
  return data ?? [];
});

/** Public content only: the service-only RPC enforces course/lesson publication and preview status. */
export const getPublicLessonPreview = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().min(1).max(120), lessonId: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.rpc("public_lesson_preview", { _course_slug: data.slug, _lesson_id: data.lessonId });
    if (error) throw new Error("Could not load this preview. Please try again.");
    return previewResult(rows, data.lessonId);
  });

export const getMentor = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().max(120) }).parse(i))
  .handler(async ({ data }) => {
    const db = createPublicServerClient();
    const { data: m } = await db
      .from("mentors")
      .select("id, name, slug, headline, photo_url, expertise, bio, course_mentors(course:courses(title, slug, subtitle, cover_url, price, sale_price, status))")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (!m) return null;
    const { course_mentors, ...rest } = m as any;
    return {
      ...rest,
      courses: (course_mentors ?? []).map((x: any) => x.course).filter((c: any) => c && c.status === "published"),
    } as typeof rest & { courses: { title: string; slug: string; subtitle: string; cover_url: string | null; price: number; sale_price: number | null }[] };
  });

const POST_CARD = "id, title, slug, excerpt, cover_url, author_name, published_at, category:blog_categories(name, slug)";

export const listPosts = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ category: z.string().max(120).optional() }).parse(i ?? {}))
  .handler(async ({ data }) => {
    const db = createPublicServerClient();
    let category: { name: string; slug: string } | null = null;
    let q = db.from("blog_posts").select(POST_CARD).eq("status", "published").order("published_at", { ascending: false }).limit(100);
    if (data.category) {
      const { data: c } = await db.from("blog_categories").select("id, name, slug").eq("slug", data.category).maybeSingle();
      if (!c) return { category: null, posts: [], notFound: true };
      category = { name: c.name, slug: c.slug };
      q = q.eq("category_id", c.id);
    }
    const { data: rows } = await q;
    return { category, posts: rows ?? [], notFound: false };
  });

export const getPost = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().max(120) }).parse(i))
  .handler(async ({ data }) => {
    const { data: p } = await createPublicServerClient()
      .from("blog_posts")
      .select(`${POST_CARD}, body, seo_title, seo_description, updated_at`)
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    return p;
  });

export const getPage = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().max(120) }).parse(i))
  .handler(async ({ data }) => {
    const { data: p } = await createPublicServerClient()
      .from("pages")
      .select("title, slug, body, seo_title, seo_description, og_image_url, updated_at, effective_date, about_content")
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    return p;
  });

export const listFaqs = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("faqs").select("id, question, answer").eq("is_published", true).order("sort_order");
  return data ?? [];
});

export const getNav = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("nav_items").select("id, location, label, url").eq("is_active", true).order("sort_order");
  const rows = data ?? [];
  return {
    header: rows.filter((r) => r.location === "header"),
    footer: rows.filter((r) => r.location.startsWith("footer")),
    columns: {
      explore: rows.filter((r) => r.location === "footer_explore"),
      support: rows.filter((r) => r.location === "footer_support"),
      policies: rows.filter((r) => r.location === "footer_policies" || r.location === "footer"),
    },
  };
});

/** Returns the new path if an old address was redirected, else null. */
export const resolveRedirect = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ path: z.string().max(300) }).parse(i))
  .handler(async ({ data }) => {
    if (!safeRedirectPath(data.path)) return null;
    // Narrow server-only lookup: never expose a privileged list operation.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: destination, error } = await supabaseAdmin.rpc("resolve_public_redirect", { _path: data.path });
    if (error) throw new Error("Could not resolve this address.");
    return safeRedirectPath(destination) ? destination : null;
  });

export const searchSite = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ q: z.string().trim().max(100) }).parse(i))
  .handler(async ({ data }) => {
    const term = data.q.replace(/[%_,()\\]/g, " ").trim();
    if (term.length < 2) return { courses: [], posts: [] };
    const db = createPublicServerClient();
    const [c, p] = await Promise.all([
      db.from("courses").select(COURSE_CARD).eq("status", "published").or(`title.ilike.%${term}%,subtitle.ilike.%${term}%`).limit(20),
      db.from("blog_posts").select(POST_CARD).eq("status", "published").or(`title.ilike.%${term}%,excerpt.ilike.%${term}%`).limit(20),
    ]);
    return { courses: c.data ?? [], posts: p.data ?? [] };
  });

export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => contactSchema.parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.rpc("store_contact_inquiry", {
      _name: data.name, _email: data.email, _phone: data.phone, _category: data.category, _message: data.message,
    });
    if (error) throw new Error(error.message.includes("Too many") ? "Too many enquiries. Please try again later." : "Could not send your message. Please try again.");
    return row;
  });

// ---------- query options ----------
export type HomeItem = { title: string; text?: string; icon?: string; url?: string };
export type HomeSection = {
  key: string; label: string; sort_order: number; is_enabled: boolean; eyebrow: string; heading: string; subheading: string;
  body: string; footnote: string; image_url: string | null; cta_label: string; cta_url: string; cta2_label: string; cta2_url: string; items: HomeItem[];
};
const HOME_COLS = "key, label, sort_order, is_enabled, eyebrow, heading, subheading, body, footnote, image_url, cta_label, cta_url, cta2_label, cta2_url, items";

/** Enabled homepage sections (ordered) plus published testimonials. */
export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const db = createPublicServerClient();
  const [s, t] = await Promise.all([
    db.from("home_sections").select(HOME_COLS).eq("is_enabled", true).order("sort_order"),
    db.from("testimonials").select("id, kind, name, course_name, quote, photo_url, video_url, thumbnail_url, is_featured").eq("is_published", true)
      .order("is_featured", { ascending: false }).order("sort_order").limit(24),
  ]);
  return { sections: (s.data ?? []) as unknown as HomeSection[], testimonials: t.data ?? [] };
});

/** Footer content lives in the 'footer' home section, so it is editable with the rest of the homepage. */
export const getFooter = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("home_sections").select(HOME_COLS).eq("key", "footer").maybeSingle();
  return (data ?? null) as unknown as HomeSection | null;
});

/** One browser request, parallel RLS-scoped reads, and no cross-visitor cache. */
export const getHomePayload = createServerFn({ method: "GET" }).handler(async () => {
  const db = createPublicServerClient();
  const [sections, testimonials, featured, latest, categories, posts, faqs] = await Promise.all([
    db.from("home_sections").select(HOME_COLS).eq("is_enabled", true).order("sort_order"),
    db.from("testimonials").select("id, kind, name, course_name, quote, photo_url, video_url, thumbnail_url, is_featured")
      .eq("is_published", true).order("is_featured", { ascending: false }).order("sort_order").limit(HOME_LIMITS.testimonials),
    db.from("courses").select(COURSE_CARD).eq("status", "published").eq("is_featured", true)
      .order("home_order").order("published_at", { ascending: false }).order("id").limit(HOME_LIMITS.courses),
    db.from("courses").select(COURSE_CARD).eq("status", "published")
      .order("published_at", { ascending: false }).order("id").limit(HOME_LIMITS.courses),
    db.from("course_categories").select("id, name, slug, description").order("sort_order").limit(HOME_LIMITS.categories),
    db.from("blog_posts").select(POST_CARD).eq("status", "published").order("published_at", { ascending: false }).limit(HOME_LIMITS.posts),
    db.from("faqs").select("id, question, answer").eq("is_published", true).order("sort_order").limit(HOME_LIMITS.faqs),
  ]);
  if ([sections, testimonials, featured, latest, categories, posts, faqs].some((result) => result.error)) {
    throw new Error("Could not load the homepage. Please try again.");
  }
  return {
    sections: (sections.data ?? []) as unknown as HomeSection[],
    testimonials: testimonials.data ?? [],
    courses: selectHomeCourses(featured.data ?? [], latest.data ?? []),
    categories: categories.data ?? [], posts: posts.data ?? [], faqs: faqs.data ?? [],
  };
});

export const pq = {
  homePayload: () => queryOptions({ queryKey: ["public", "home-payload"], queryFn: () => getHomePayload(), staleTime: 60_000 }),
  home: () => queryOptions({ queryKey: ["public", "home"], queryFn: () => getHome() }),
  footer: () => queryOptions({ queryKey: ["public", "footer"], queryFn: () => getFooter() }),
  courses: (category?: string) =>
    queryOptions({ queryKey: ["public", "courses", category ?? "all"], queryFn: () => listCourses({ data: category ? { category } : {} }) }),
  featured: () => queryOptions({ queryKey: ["public", "courses", "featured"], queryFn: () => listCourses({ data: { featured: true } }) }),
  categories: () => queryOptions({ queryKey: ["public", "categories"], queryFn: () => listCategories() }),
  course: (slug: string) => queryOptions({ queryKey: ["public", "course", slug], queryFn: () => getCourse({ data: { slug } }) }),
  lessonPreview: (slug: string, lessonId: string) => queryOptions({ queryKey: ["public", "lesson-preview", slug, lessonId], queryFn: () => getPublicLessonPreview({ data: { slug, lessonId } }), staleTime: 0 }),
  mentors: () => queryOptions({ queryKey: ["public", "mentors"], queryFn: () => listMentors() }),
  mentor: (slug: string) => queryOptions({ queryKey: ["public", "mentor", slug], queryFn: () => getMentor({ data: { slug } }) }),
  posts: (category?: string) =>
    queryOptions({ queryKey: ["public", "posts", category ?? "all"], queryFn: () => listPosts({ data: category ? { category } : {} }) }),
  post: (slug: string) => queryOptions({ queryKey: ["public", "post", slug], queryFn: () => getPost({ data: { slug } }) }),
  page: (slug: string) => queryOptions({ queryKey: ["public", "page", slug], queryFn: () => getPage({ data: { slug } }) }),
  faqs: () => queryOptions({ queryKey: ["public", "faqs"], queryFn: () => listFaqs() }),
  nav: () => queryOptions({ queryKey: ["public", "nav"], queryFn: () => getNav() }),
  search: (q: string) => queryOptions({ queryKey: ["public", "search", q], queryFn: () => searchSite({ data: { q } }) }),
};
