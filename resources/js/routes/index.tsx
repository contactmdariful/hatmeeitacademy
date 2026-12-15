import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { pq, type HomeSection } from "@/lib/public.functions";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import heroImg from "@/assets/hero-founder-scenario.webp";
import {
  About, Benefits, Categories, Challenges, FeaturedCourses, FinalCta, Hero, How, Membership, Resources, Reviews, VideoStories, Why,
} from "@/components/home/sections";

export const Route = createFileRoute("/")({
  staleTime: 60_000,
  loader: ({ context }) => context.queryClient.ensureQueryData(pq.homePayload()),
  head: ({ loaderData }) => ({
    meta: [
      { title: "Hatmee IT Academy — Digital Skills to Grow Your Business" },
      { name: "description", content: "উদ্যোক্তাদের জন্য practical digital skills: Website, E-commerce, Digital Marketing, Design ও Business Technology শিখুন Hatmee IT Academy-তে।" },
      { property: "og:title", content: "Hatmee IT Academy — Digital Skills for Entrepreneurs" },
      { property: "og:description", content: "Build your business. Master digital skills. Grow with confidence." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://hatmeeitacademy.com/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: "https://hatmeeitacademy.com/" },
      { rel: "preload", as: "image", href: loaderData?.sections.find((s) => s.key === "hero")?.image_url || heroImg, fetchPriority: "high" },
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@type": "EducationalOrganization", name: "Hatmee IT Academy", url: "/" }) }],
  }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: Home,
});

function Home() {
  const { data: home } = useSuspenseQuery(pq.homePayload());
  const { courses, categories, posts, faqs } = home;
  const t = home.testimonials as any[];
  const stories = t.filter((x) => x.kind === "video" && x.video_url);
  const reviews = t.filter((x) => x.kind === "text" && x.quote);

  const render = (s: HomeSection) => {
    switch (s.key) {
      case "hero": return <Hero key={s.key} s={s} />;
      case "benefits": return <Benefits key={s.key} s={s} />;
      case "featured_courses": return <FeaturedCourses key={s.key} s={s} courses={courses} />;
      case "categories": return <Categories key={s.key} s={s} categories={categories} />;
      case "challenges": return <Challenges key={s.key} s={s} />;
      case "why": return <Why key={s.key} s={s} />;
      case "how": return <How key={s.key} s={s} />;
      case "video_stories": return <VideoStories key={s.key} s={s} stories={stories} />;
      case "reviews": return <Reviews key={s.key} s={s} reviews={reviews} />;
      case "about": return <About key={s.key} s={s} />;
      case "membership": return <Membership key={s.key} s={s} />;
      case "resources": return <Resources key={s.key} s={s} posts={posts} faqs={faqs} />;
      case "final_cta": return <FinalCta key={s.key} s={s} />;
      default: return null; // e.g. "footer" is rendered by the site footer
    }
  };

  return <PublicLayout>{home.sections.map(render)}</PublicLayout>;
}
