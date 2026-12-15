import { ArrowRight, Check, Quote, Star } from "lucide-react";
import heroImg from "@/assets/hero-founder-scenario.webp";
import ctaImg from "@/assets/cta-founder-growth-left.webp";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { CourseCard, PostCard } from "@/components/site/cards";
import type { HomeSection } from "@/lib/public.functions";
import { Container, Cta, Hi, HomeIcon, SectionHead, SmartLink } from "./parts";
import { VideoStory, type Story } from "./VideoStory";

type S = { s: HomeSection };

const FLOAT_POS = [
  "left-0 top-[14%] sm:top-[18%] sm:-left-4",
  "right-0 top-[4%] sm:top-[8%] sm:-right-2",
  "left-0 bottom-[10%] sm:bottom-[16%] sm:left-2",
  "right-0 bottom-[28%] sm:bottom-[26%] sm:right-2",
];

export function Hero({ s }: S) {
  return (
    <section className="dark relative overflow-hidden bg-stage text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow" />
      <Container className="relative grid items-center gap-5 py-6 sm:gap-8 sm:py-12 md:grid-cols-[1.1fr_0.9fr] md:gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:py-14">
        <div className="hero-copy text-center md:text-left">
          {s.eyebrow && (
            <p className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary sm:text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />{s.eyebrow}
            </p>
          )}
          <h1 className="mt-6 text-balance text-[2rem] font-bold leading-[1.22] sm:text-5xl md:text-[2.5rem] lg:text-[3.3rem] lg:leading-[1.16]"><Hi text={s.heading} /></h1>
          {s.body && <p className="mx-auto mt-5 max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base md:mx-0 lg:text-base">{s.body}</p>}
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:flex-col md:items-start lg:flex-row lg:justify-start">
            <Cta label={s.cta_label} url={s.cta_url} className="shadow-glow" />
            <Cta label={s.cta2_label} url={s.cta2_url} variant="outline" />
          </div>
          {s.footnote && (
            <p className="mt-8 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground md:justify-start">
              {s.footnote.split(".").map((x) => x.trim()).filter(Boolean).map((x) => <span key={x} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-primary" />{x}</span>)}
            </p>
          )}
        </div>
        <div className="hero-visual relative mx-auto w-full max-w-[340px] sm:max-w-[420px] md:max-w-none lg:max-w-[480px]">
          <div className="absolute inset-x-6 bottom-0 top-10 rounded-full border border-primary/30" />
          <div className="absolute inset-x-14 bottom-6 top-20 rounded-full border border-primary/20" />
          <img
            src={s.image_url || heroImg} alt="MD Ariful Islam — Hatmee IT Academy"
            width={836} height={1045} fetchPriority="high" decoding="async"
            className="relative z-10 mx-auto h-auto w-[86%] drop-shadow-2xl [mask-image:linear-gradient(to_bottom,black_80%,transparent)]"
          />
          {s.items.slice(0, 4).map((it, i) => (
            <div key={i} className={`glass absolute z-20 flex max-w-[48%] animate-float items-center gap-2 whitespace-nowrap sm:max-w-none rounded-xl px-2.5 py-2 shadow-glow sm:gap-2.5 sm:rounded-2xl sm:px-3 sm:py-2.5 ${FLOAT_POS[i]}`} style={{ animationDelay: `${i * 0.8}s` }}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary bg-gradient-cta text-primary-foreground sm:h-8 sm:w-8 sm:rounded-xl"><HomeIcon name={it.icon} className="h-4 w-4" /></span>
              <span className="min-w-0 leading-tight"><span className="block truncate text-[11px] font-semibold sm:text-xs">{it.title}</span>{it.text && <span className="block truncate text-[10px] text-muted-foreground sm:text-[11px]">{it.text}</span>}</span>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function Benefits({ s }: S) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHead heading={s.heading} sub={s.subheading} center />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {s.items.map((it, i) => (
            <div key={i} className="group flex gap-4 rounded-2xl border border-border bg-card surface-glass p-5 transition-all hover:-translate-y-1 hover:border-primary/40 hover:shadow-glow sm:block sm:p-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl icon-warm bg-primary-soft text-primary"><HomeIcon name={it.icon} className="h-6 w-6" /></span>
              <div className="min-w-0"><h3 className="text-lg font-semibold sm:mt-5">{it.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:mt-2">{it.text}</p></div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function FeaturedCourses({ s, courses }: S & { courses: any[] }) {
  return (
    <section id="courses" className="bg-section py-16 sm:py-20">
      <Container>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHead heading={s.heading} sub={s.subheading} />
          <Cta label={s.cta_label} url={s.cta_url} variant="outline" className="self-start md:self-auto" />
        </div>
        {courses.length === 0 ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex aspect-[4/5] flex-col justify-end rounded-2xl border border-dashed border-primary/40 bg-card surface-glass p-5">
                <div className="mb-4 h-24 rounded-xl bg-gradient-to-br from-primary/25 to-primary/5" />
                <div className="h-3 w-3/4 rounded bg-muted" />
                <div className="mt-2 h-3 w-1/2 rounded bg-muted" />
                {i === 0 && <p className="mt-4 text-sm text-muted-foreground">{s.footnote || "New courses are coming soon."}</p>}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{courses.slice(0, 6).map((c) => <CourseCard key={c.id} c={c} />)}</div>
        )}
      </Container>
    </section>
  );
}

export function Categories({ s, categories }: S & { categories: { id: string; name: string; slug: string; description: string }[] }) {
  // Real course categories when they exist; otherwise the editor-defined cards.
  const cards = categories.length
    ? categories.map((c, i) => ({ title: c.name, text: c.description, url: `/categories/${c.slug}`, icon: s.items[i]?.icon }))
    : s.items;
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHead heading={s.heading} sub={s.subheading} center />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((it, i) => (
            <SmartLink key={i} url={it.url || "/courses"} className="group flex gap-4 rounded-2xl border border-border bg-card surface-glass p-5 transition-colors hover:border-primary/50">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl icon-warm bg-secondary text-primary"><HomeIcon name={it.icon} className="h-6 w-6" /></span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 font-semibold group-hover:text-primary">{it.title}<ArrowRight className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" /></span>
                {it.text && <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{it.text}</span>}
              </span>
            </SmartLink>
          ))}
        </div>
        <div className="mt-10 text-center"><Cta label={s.cta_label} url={s.cta_url} variant="outline" /></div>
      </Container>
    </section>
  );
}

export function Challenges({ s }: S) {
  return (
    <section className="dark relative overflow-hidden bg-stage py-16 text-foreground sm:py-24">
      <div className="pointer-events-none absolute inset-0 bg-glow opacity-60" />
      <Container className="relative grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
        <div>
          <SectionHead eyebrow={s.eyebrow} heading={s.heading} sub={s.body} />
          <Cta label={s.cta_label} url={s.cta_url} className="mt-8 shadow-glow" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {s.items.map((it, i) => (
            <div key={i} className="glass rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary bg-gradient-cta text-primary-foreground"><HomeIcon name={it.icon} className="h-5 w-5" /></span>
                <span className="font-display text-2xl font-bold text-muted-foreground/40">0{i + 1}</span>
              </div>
              <h3 className="mt-4 font-semibold">{it.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{it.text}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function Why({ s }: S) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHead eyebrow={s.eyebrow} heading={s.heading} sub={s.subheading} center />
        <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {s.items.map((it, i) => (
            <div key={i} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-primary text-primary"><HomeIcon name={it.icon} className="h-5 w-5" /></span>
              <div><h3 className="font-semibold">{it.title}</h3><p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{it.text}</p></div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function How({ s }: S) {
  return (
    <section className="bg-section py-16 sm:py-20">
      <Container>
        <SectionHead eyebrow={s.eyebrow} heading={s.heading} center />
        <ol className="relative mt-12 grid gap-6 md:grid-cols-5 md:gap-4">
          <div className="absolute left-6 top-6 hidden h-0.5 w-[calc(100%-3rem)] bg-primary/25 md:block" aria-hidden="true" />
          {s.items.map((it, i) => (
            <li key={i} className="relative flex gap-4 md:flex-col md:gap-0">
              <span className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground shadow-glow">{i + 1}</span>
              <div className="md:mt-5"><h3 className="font-semibold">{it.title}</h3><p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{it.text}</p></div>
            </li>
          ))}
        </ol>
        <div className="mt-12 text-center"><Cta label={s.cta_label} url={s.cta_url} /></div>
      </Container>
    </section>
  );
}

export function VideoStories({ s, stories }: S & { stories: Story[] }) {
  if (stories.length === 0) return null; // only approved student videos
  return (
    <section className="dark relative overflow-hidden bg-stage py-16 text-foreground sm:py-20">
      <div className="pointer-events-none absolute inset-0 bg-glow opacity-70" />
      <Container className="relative">
        <SectionHead heading={s.heading} sub={s.subheading} center />
        {s.body && <p className="mx-auto mt-4 max-w-2xl text-center text-sm text-muted-foreground">{s.body}</p>}
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{stories.slice(0, 6).map((x) => <VideoStory key={x.id} s={x} />)}</div>
        <div className="mt-10 text-center"><Cta label={s.cta_label} url={s.cta_url} variant="outline" /></div>
      </Container>
    </section>
  );
}

export function Reviews({ s, reviews }: S & { reviews: Story[] }) {
  if (reviews.length === 0) return null; // only approved reviews
  return (
    <section className="dark relative overflow-hidden bg-stage py-16 text-foreground sm:py-20">
      <div className="pointer-events-none absolute inset-0 bg-glow opacity-40" />
      <Container className="relative">
        <SectionHead heading={s.heading} sub={s.subheading} center />
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {reviews.slice(0, 6).map((r) => (
            <figure key={r.id} className="glass flex flex-col rounded-2xl p-6 shadow-glow transition-transform hover:-translate-y-1">
              <div className="flex items-center justify-between">
                <Quote className="h-8 w-8 text-primary" />
                <span className="flex gap-0.5 text-primary">{[0, 1, 2, 3, 4].map((i) => <Star key={i} className="h-4 w-4 fill-current" />)}</span>
              </div>
              <blockquote className="mt-4 flex-1 text-pretty leading-relaxed">{r.quote}</blockquote>
              <figcaption className="mt-6 flex items-center gap-3 border-t border-foreground/10 pt-4">
                {r.photo_url
                  ? <img src={r.photo_url} alt="" loading="lazy" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-primary/60" />
                  : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/20 font-semibold text-primary">{r.name.slice(0, 1)}</span>}
                <span className="min-w-0"><span className="block truncate font-semibold">{r.name}</span>{r.course_name && <span className="block text-xs text-muted-foreground">Student of {r.course_name}</span>}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-10 text-center"><Cta label={s.cta_label} url={s.cta_url} variant="outline" /></div>
      </Container>
    </section>
  );
}

export function About({ s }: S) {
  return (
    <section className="py-16 sm:py-20">
      <Container className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="order-2 lg:order-1">
          <SectionHead eyebrow={s.eyebrow} heading={s.heading} />
          {s.body.split(/\n\s*\n/).map((p, i) => <p key={i} className="mt-4 leading-relaxed text-muted-foreground">{p}</p>)}
          <Cta label={s.cta_label} url={s.cta_url} variant="outline" className="mt-8" />
        </div>
        <div className="order-1 lg:order-2">
          {s.image_url
            ? <img src={s.image_url} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-3xl object-cover" />
            : s.footnote && (
              <div className="dark relative overflow-hidden rounded-3xl bg-background p-8 text-foreground sm:p-10">
                <div className="pointer-events-none absolute inset-0 bg-glow" />
                <p className="relative text-xs font-semibold uppercase tracking-[0.2em] text-primary">Our mission</p>
                <p className="relative mt-4 font-display text-xl font-semibold leading-snug sm:text-2xl">{s.footnote}</p>
              </div>
            )}
        </div>
      </Container>
    </section>
  );
}

export function Membership({ s }: S) {
  return (
    <section className="dark relative overflow-hidden bg-stage py-16 text-foreground sm:py-24">
      <div className="pointer-events-none absolute inset-0 bg-glow opacity-50" />
      <Container className="relative">
        <SectionHead eyebrow={s.eyebrow} heading={s.heading} sub={s.body} center />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {s.items.map((it, i) => (
            <div key={i} className="glass rounded-2xl p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl icon-warm bg-primary-soft text-primary"><HomeIcon name={it.icon} className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold">{it.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{it.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <Cta label={s.cta_label} url={s.cta_url} className="shadow-glow" />
          <Cta label={s.cta2_label} url={s.cta2_url} variant="outline" />
        </div>
      </Container>
    </section>
  );
}

export function Resources({ s, posts, faqs }: S & { posts: any[]; faqs: { id: string; question: string; answer: string }[] }) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        {posts.length > 0 && (
          <>
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <SectionHead heading={s.heading} sub={s.subheading} />
              <Cta label={s.cta_label} url={s.cta_url} variant="outline" className="self-start md:self-auto" />
            </div>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{posts.slice(0, 3).map((p) => <PostCard key={p.id} p={p} />)}</div>
          </>
        )}
        {faqs.length > 0 && (
          <div className={posts.length ? "mt-20 grid gap-8 lg:grid-cols-[0.8fr_1.2fr]" : "grid gap-8 lg:grid-cols-[0.8fr_1.2fr]"}>
            <div>
              <SectionHead eyebrow="FAQ" heading={s.footnote || "Frequently asked questions"} />
              <Cta label={s.cta2_label} url={s.cta2_url} variant="ghost" size="default" className="mt-4 px-0 text-primary" />
            </div>
            <Accordion type="single" collapsible className="rounded-2xl border border-border bg-card px-5">
              {faqs.slice(0, 6).map((f) => (
                <AccordionItem key={f.id} value={f.id}>
                  <AccordionTrigger className="text-left font-semibold">{f.question}</AccordionTrigger>
                  <AccordionContent className="leading-relaxed text-muted-foreground">{f.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        )}
      </Container>
    </section>
  );
}

export function FinalCta({ s }: S) {
  return (
    <section className="border-t border-border bg-stage py-12 sm:py-16">
      <Container>
        <div className="relative overflow-hidden py-8 text-foreground md:py-12">
          <div className="relative z-10 max-w-xl text-center md:text-left">
            <h2 className="text-balance text-3xl font-extrabold leading-tight sm:text-4xl">{s.heading.replace(/\*\*/g, "")}</h2>
            {s.body && <p className="mt-4 text-pretty leading-relaxed opacity-90">{s.body}</p>}
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
              <Cta label={s.cta_label} url={s.cta_url} />
              {s.cta2_label && s.cta2_url && (
                <SmartLink url={s.cta2_url} className="inline-flex h-10 items-center justify-center rounded-full border border-current px-8 text-sm font-medium">{s.cta2_label}</SmartLink>
              )}
            </div>
            {s.footnote && <p className="mt-8 font-display text-sm font-semibold opacity-90">{s.footnote}</p>}
          </div>
          <img src={s.image_url || ctaImg} alt="" loading="lazy" decoding="async" width={928} height={1152}
            className="pointer-events-none absolute bottom-0 right-0 hidden h-full w-auto md:block lg:right-8" />
        </div>
      </Container>
    </section>
  );
}

