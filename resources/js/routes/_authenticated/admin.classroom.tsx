import { ClassroomFeed } from "@/components/admin/ClassroomFeed";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteFeedItem, learnq, saveAnnouncement, saveLiveSession } from "@/lib/learning.functions";

export const Route = createFileRoute("/_authenticated/admin/classroom")({
  head: () => ({ meta: [{ title: "Live classes & announcements — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage classroom at Hatmee IT Academy." }, { property: "og:title", content: "Live classes & announcements — Hatmee Admin" }, { property: "og:description", content: "Manage classroom at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ClassroomPage,
});

function ClassroomPage() {
  const courses = useQuery(learnq.teachCourses());
  const [courseId, setCourseId] = useState("");
  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Live classes & announcements</h1>
        <p className="text-sm text-muted-foreground">Enrolled students see these in their course player.</p>
      </div>
      <Select value={courseId} onValueChange={setCourseId}>
        <SelectTrigger className="max-w-md"><SelectValue placeholder={courses.isLoading ? "Loading…" : "Choose a course"} /></SelectTrigger>
        <SelectContent>{(courses.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
      </Select>
      {courseId && <ClassroomFeed courseId={courseId} />}
    </div>
  );
}

