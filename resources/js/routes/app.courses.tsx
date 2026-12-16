import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "lucide-react";
import { AppShell, requireAppSession } from "@/components/app/AppShell";
import { CourseCard } from "@/components/app/CourseCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { lq } from "@/lib/lms.functions";

export const Route = createFileRoute("/app/courses")({
  beforeLoad: requireAppSession,
  head: () => ({ meta: [{ title: "My Courses" }, { name: "robots", content: "noindex" }] }),
  component: AppCourses,
});

function AppCourses() {
  const { data, isPending, isError, refetch } = useQuery(lq.myCourses());
  const [q, setQ] = useState("");
  const list = (data ?? []).filter((c) => c.course.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <AppShell>
      <h1 className="text-xl font-bold">My Courses</h1>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Course খুঁজুন" aria-label="Course খুঁজুন" className="h-11 rounded-xl pl-9" />
      </div>
      {isError ? (
        <div className="mt-10 text-center"><p className="text-sm text-muted-foreground">লোড করা যায়নি।</p><Button className="mt-3" onClick={() => void refetch()}>আবার চেষ্টা</Button></div>
      ) : (
        <div className="mt-4 space-y-3">
          {isPending ? [0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />) : list.map((c) => <CourseCard key={c.id} c={c} />)}
          {!isPending && !list.length && <p className="py-10 text-center text-sm text-muted-foreground">কোনো course পাওয়া যায়নি।</p>}
        </div>
      )}
    </AppShell>
  );
}
