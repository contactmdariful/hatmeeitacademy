import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { EmptyState, PageHero } from "@/components/site/cards";
import { Markdown } from "@/components/site/Markdown";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/faq")({
  loader: ({ context }) => context.queryClient.ensureQueryData(pq.faqs()),
  head: () => seoHead({ title: "Frequently asked questions", description: "Answers to common questions about courses, payments and membership at Hatmee IT Academy.", path: "/faq" }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: FaqPage,
});

function FaqPage() {
  const { data } = useSuspenseQuery(pq.faqs());
  return (
    <PublicLayout>
      <PageHero eyebrow="FAQ" title="Frequently asked questions" />
      <div className="mx-auto max-w-3xl px-4 py-10">
        {data.length ? (
          <Accordion type="single" collapsible>
            {data.map((f) => (
              <AccordionItem key={f.id} value={f.id}>
                <AccordionTrigger className="text-left text-base">{f.question}</AccordionTrigger>
                <AccordionContent><Markdown>{f.answer}</Markdown></AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        ) : (
          <EmptyState text="Questions and answers will appear here soon." />
        )}
      </div>
    </PublicLayout>
  );
}
