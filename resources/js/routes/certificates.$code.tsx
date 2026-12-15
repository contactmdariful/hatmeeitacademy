import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Printer, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "@/components/site/PublicLayout";
import { learnq } from "@/lib/learning.functions";

export const Route = createFileRoute("/certificates/$code")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(learnq.verify(params.code)),
  head: ({ loaderData: c }) => ({
    meta: [
      { title: c ? `Certificate — ${c.course_title} | Hatmee IT Academy` : "Certificate not found — Hatmee IT Academy" },
      { name: "description", content: c ? `${c.student_name} completed ${c.course_title} at Hatmee IT Academy.` : "Verify a Hatmee IT Academy certificate." },
      { property: "og:title", content: c ? `${c.student_name} — ${c.course_title}` : "Certificate verification" },
      { property: "og:description", content: "Verified certificate from Hatmee IT Academy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CertificatePage,
});

function CertificatePage() {
  const { code } = Route.useParams();
  const { data: c } = useSuspenseQuery(learnq.verify(code));
  if (!c || c.revoked)
    return (
      <PublicLayout>
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <XCircle className="mx-auto h-12 w-12 text-destructive" />
          <h1 className="mt-4 text-2xl font-bold">{c?.revoked ? "Certificate revoked" : "Certificate not found"}</h1>
          <p className="mt-2 text-muted-foreground">Code: {code}</p>
        </div>
      </PublicLayout>
    );
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <p className="flex items-center gap-2 text-sm font-medium text-primary"><ShieldCheck className="h-5 w-5" />Verified certificate</p>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" />Print / Save as PDF</Button>
        </div>
        <div className="aspect-[1.414/1] w-full rounded-lg border-8 border-primary bg-card p-8 text-center text-card-foreground shadow-xl md:p-14">
          <div className="flex h-full flex-col items-center justify-center rounded border border-primary/30 p-6">
            <p className="font-display text-lg font-bold md:text-2xl">Hatmee <span className="text-primary">IT Academy</span></p>
            <p className="mt-6 text-xs uppercase tracking-[0.3em] text-muted-foreground md:text-sm">Certificate of completion</p>
            <p className="mt-6 text-sm text-muted-foreground">This certifies that</p>
            <p className="mt-2 font-display text-3xl font-bold md:text-5xl">{c.student_name}</p>
            <p className="mt-4 text-sm text-muted-foreground">has successfully completed</p>
            <p className="mt-2 text-xl font-semibold md:text-2xl">{c.course_title}</p>
            <div className="mt-auto flex w-full justify-between pt-8 text-xs text-muted-foreground">
              <span>Issued {new Date(c.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span>
              <span>Verify: {c.code}</span>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
