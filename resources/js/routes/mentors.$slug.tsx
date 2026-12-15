import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { User } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Markdown } from "@/components/site/Markdown";
import { CourseCard } from "@/components/site/cards";
import { Badge } from "@/components/ui/badge";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { redirectOrNotFound, seoHead } from "@/lib/seo";

export const Route = createFileRoute("/mentors/$slug")({
  loader: async ({ context, params }) => {
    const m = await context.queryClient.ensureQueryData(pq.mentor(params.slug));
    if (!m) return redirectOrNotFound(`/mentors/${params.slug}`);
    return m;
  },
  head: ({ loaderData: m, params }) =>
    m
      ? {
          ...seoHead({ title: m.name, description: m.headline || `Mentor at Hatmee IT Academy`, path: `/mentors/${params.slug}`, type: "profile", image: m.photo_url }),
          scripts: [{ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@type": "Person", name: m.name, jobTitle: m.headline, worksFor: { "@type": "Organization", name: "Hatmee IT Academy" } }) }],
        }
      : { meta: [{ title: "Mentor unavailable" }, { name: "robots", content: "noindex" }] },
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="mentor" />,
  component: MentorPage,
});

function MentorPage() {
  const { slug } = Route.useParams();
  const { data: m } = useSuspenseQuery(pq.mentor(slug));
  if (!m) return null;
  const skills = m.expertise.split(",").map((s: string) => s.trim()).filter(Boolean);
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          {m.photo_url ? <img src={m.photo_url} alt={m.name} className="h-32 w-32 rounded-full object-cover" /> : <div className="flex h-32 w-32 items-center justify-center rounded-full bg-primary-soft text-primary"><User className="h-12 w-12" /></div>}
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">Mentor</p>
            <h1 className="mt-1 text-3xl font-bold md:text-4xl">{m.name}</h1>
            <p className="mt-1 text-muted-foreground">{m.headline}</p>
            <div className="mt-3 flex flex-wrap gap-2">{skills.map((s: string) => <Badge key={s} variant="secondary" className="font-normal">{s}</Badge>)}</div>
          </div>
        </div>
        {m.bio && <div className="mt-10"><Markdown>{m.bio}</Markdown></div>}
        {m.courses.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold">Courses by {m.name.split(" ")[0]}</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {m.courses.map((c: any) => <CourseCard key={c.slug} c={{ ...c, id: c.slug, delivery: "course", duration_text: "" }} />)}
            </div>
          </section>
        )}
      </div>
    </PublicLayout>
  );
}
