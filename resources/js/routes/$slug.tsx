import { createFileRoute, Link } from "@tanstack/react-router";
import { CookieControls } from "@/components/site/Tracking";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Markdown } from "@/components/site/Markdown";
import { PageHero } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { redirectOrNotFound, seoHead } from "@/lib/seo";
import { AboutPage } from "@/components/site/AboutPage";
import { readAboutContent } from "@/lib/about-page";
import { PolicyPage } from "@/components/site/PolicyPage";

// CMS pages: /about, /privacy, /terms, /refund-policy and custom landing pages.
export const Route = createFileRoute("/$slug")({
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(pq.page(params.slug));
    if (!p) return redirectOrNotFound(`/${params.slug}`);
    return p;
  },
  head: ({ loaderData: p, params }) => {
    if (!p) return { meta: [{ title: "Page not found — Hatmee IT Academy" }, { name: "robots", content: "noindex" }] };
    // Plain reads (not readAboutContent) so this <head> code doesn't pull zod into the entry bundle.
    const ac = params.slug === "about" && p.about_content && typeof p.about_content === "object" ? (p.about_content as Record<string, unknown>) : null;
    const intro = typeof ac?.intro === "string" && ac.intro.trim() ? ac.intro.trim() : undefined;
    const img = typeof ac?.image_url === "string" && ac.image_url.startsWith("https://") ? ac.image_url : undefined;
    return seoHead({ title: p.seo_title || p.title, description: p.seo_description || intro || p.title, path: `/${params.slug}`, image: img ?? p.og_image_url });
  },
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: CmsPage,
});

function CmsPage() {
  const { slug } = Route.useParams();
  const { data: p } = useSuspenseQuery(pq.page(slug));
  if (!p) return null;
  const about = slug === "about" ? readAboutContent(p.about_content) : null;
  if (about) return <PublicLayout><AboutPage title={p.title} body={p.body} content={about} /></PublicLayout>;
  if (slug === "privacy" || slug === "terms" || slug === "refund-policy") return <PublicLayout><PolicyPage slug={slug} title={p.title} body={p.body} description={p.seo_description} updatedAt={p.updated_at} effectiveDate={p.effective_date} /></PublicLayout>;
  const isPolicy = ["privacy", "terms", "refund-policy", "cookies"].includes(slug);
  return (
    <PublicLayout>
      <PageHero title={p.title} />
      <div className="mx-auto max-w-3xl px-4 py-10">
        {isPolicy && <nav aria-label="Policies" className="mb-8 flex flex-wrap gap-x-6 gap-y-3 border-b border-border pb-5">{[{ slug: "privacy", title: "Privacy" }, { slug: "terms", title: "Terms" }, { slug: "refund-policy", title: "Refund Policy" }, { slug: "cookies", title: "Cookies" }].map((page) => <Link key={page.slug} to="/$slug" params={{ slug: page.slug }} className={`text-sm font-medium ${slug === page.slug ? "text-primary" : "text-muted-foreground"}`}>{page.title}</Link>)}</nav>}
        {isPolicy && <p className="mb-6 text-xs text-muted-foreground">Last updated: {new Date(p.updated_at).toLocaleDateString("en-GB")}</p>}
        {isPolicy && <p className="mb-6 text-sm font-medium">Effective date: {p.effective_date || "Not set"}</p>}
        <Markdown>{p.body}</Markdown>
        {slug === "cookies" && <CookieControls />}
        {isPolicy && <div className="mt-10 border-t border-border pt-6 text-sm"><Link to="/contact" className="font-medium text-primary">Questions? Contact the Academy →</Link></div>}
      </div>
    </PublicLayout>
  );
}
