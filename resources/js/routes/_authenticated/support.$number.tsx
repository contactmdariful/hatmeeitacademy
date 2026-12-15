import { studentRouteGuard } from "@/lib/student-route-guard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { StudentShell } from "@/components/student/StudentShell";
import { TicketStatus, TicketThread } from "@/components/support/TicketThread";
import { mq } from "@/lib/membership.functions";

export const Route = createFileRoute("/_authenticated/support/$number")({
  beforeLoad: studentRouteGuard,
  loader: ({ context, params }) => context.queryClient.ensureQueryData(mq.ticket(params.number)),
  head: ({ params }) => ({ meta: [{ title: `Ticket ${params.number} — Hatmee IT Academy` }, { name: "description", content: "Your support conversation." }, { name: "robots", content: "noindex" }, { property: "og:title", content: `Ticket ${params.number} — Hatmee IT Academy` }, { property: "og:description", content: "Your support conversation." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: TicketPage,
});

function TicketPage() {
  const { number } = Route.useParams();
  const { data } = useSuspenseQuery(mq.ticket(number));
  return (
    <StudentShell>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <Link to="/support" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />All tickets</Link>
        {data && (
          <div>
            <h1 className="text-2xl font-bold">{data.ticket.subject}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{data.ticket.ticket_number}</span><TicketStatus t={data.ticket} />
              {data.ticket.due_at && !data.ticket.first_response_at && <span>· We'll reply by {new Date(data.ticket.due_at).toLocaleString()}</span>}
            </div>
          </div>
        )}
        <TicketThread number={number} />
      </div>
    </StudentShell>
  );
}
