import { sp, type SearchRaw } from "@/lib/search-params";
import { CurriculumEditor } from "@/components/admin/CurriculumEditor";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteCurriculumItem, lq, saveLesson, saveSection } from "@/lib/lms.functions";
import { toEmbed } from "@/lib/lms-rules";
import { deleteQuestion, learnq, saveQuestion } from "@/lib/learning.functions";

export const Route = createFileRoute("/_authenticated/admin/curriculum")({
  validateSearch: (s: SearchRaw) => ({ course: sp.uuid(s.course) }),
  head: () => ({ meta: [{ title: "Curriculum — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage curriculum at Hatmee IT Academy." }, { property: "og:title", content: "Curriculum — Hatmee Admin" }, { property: "og:description", content: "Manage curriculum at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(lq.courseOptions()),
  component: CurriculumPage,
});

function CurriculumPage() {
  const { course } = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const { data: courses } = useSuspenseQuery(lq.courseOptions());
  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Curriculum</h1>
        <p className="text-sm text-muted-foreground">Add sections and lessons to a course. Lessons marked “free preview” are visible to everyone signed in.</p>
      </div>
      <Select value={course ?? ""} onValueChange={(v) => nav({ search: { course: v } })}>
        <SelectTrigger className="max-w-md"><SelectValue placeholder="Choose a course" /></SelectTrigger>
        <SelectContent>{courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.title} ({c.status})</SelectItem>)}</SelectContent>
      </Select>
      {course && <CurriculumEditor courseId={course} />}
    </div>
  );
}

