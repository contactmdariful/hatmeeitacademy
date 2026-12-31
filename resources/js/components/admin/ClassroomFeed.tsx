import { bq } from "@/lib/batches.functions";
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

export function ClassroomFeed({ courseId, only }: { courseId: string; only?: "announcements" | "live" }) {
  const q = useQuery(learnq.feedAdmin(courseId));
  const batches = useQuery(bq.list(courseId));
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({queryKey:["mentor"]}); };
  const saveA = useServerFn(saveAnnouncement);
  const saveL = useServerFn(saveLiveSession);
  const del = useServerFn(deleteFeedItem);
  const [a, setA] = useState({ title: "", body: "" });
  const [liveId, setLiveId] = useState<string | undefined>();
  const [l, setL] = useState({ title: "", starts: "", duration: "60", join: "", rec: "", batch: "" });
  const ma = useMutation({
    mutationFn: () => saveA({ data: { courseId, ...a } }),
    onSuccess: () => { toast.success("Announcement posted"); setA({ title: "", body: "" }); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const ml = useMutation({
    mutationFn: () => saveL({ data: { id: liveId, courseId, title: l.title, starts_at: new Date(l.starts).toISOString(), duration_minutes: Number(l.duration) || 60, join_url: l.join, recording_url: l.rec, batchId: l.batch || undefined } }),
    onSuccess: () => { toast.success("Live class scheduled"); setL({ title: "", starts: "", duration: "60", join: "", rec: "", batch: "" }); setLiveId(undefined); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const md = useMutation({
    mutationFn: (v: { kind: "announcement" | "live"; id: string }) => del({ data: v }),
    onSuccess: () => { toast.success("Deleted"); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className={only ? "grid gap-6" : "grid gap-6 xl:grid-cols-2"}>
      {only !== "announcements" && <Card>
        <CardHeader><CardTitle className="text-base">Schedule a live class</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1"><Label>Title</Label><Input value={l.title} onChange={(e) => setL({ ...l, title: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Starts</Label><Input type="datetime-local" value={l.starts} onChange={(e) => setL({ ...l, starts: e.target.value })} /></div>
            <div className="space-y-1"><Label>Minutes</Label><Input type="number" min={5} value={l.duration} onChange={(e) => setL({ ...l, duration: e.target.value })} /></div>
          </div>
          <div className="space-y-1"><Label>Join link (Zoom / Meet)</Label><Input value={l.join} onChange={(e) => setL({ ...l, join: e.target.value })} /></div>
          {(batches.data?.batches ?? []).length > 0 && <div className="space-y-1"><Label>Batch</Label>
            <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={l.batch} onChange={(e) => setL({ ...l, batch: e.target.value })}>
              <option value="">All students of this course</option>{batches.data!.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
          <div className="space-y-1"><Label>Recording link (after class)</Label><Input value={l.rec} onChange={(e) => setL({ ...l, rec: e.target.value })} /></div>
          <Button disabled={!l.title || !l.starts || ml.isPending} onClick={() => ml.mutate()}>{liveId ? "Save live class" : "Schedule"}</Button>
          <div className="space-y-2 pt-2">
            {(q.data?.live ?? []).map((x: any) => (
              <div key={x.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
                <span className="flex-1">{x.title} · {new Date(x.starts_at).toLocaleString()}</span>
                <Button variant="outline" size="sm" onClick={() => { setLiveId(x.id); const date = new Date(x.starts_at); setL({ title: x.title, starts: new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16), duration: String(x.duration_minutes), join: x.join_url || "", rec: x.recording_url || "", batch: x.batch_id || "" }); }}>Edit</Button>
                <Button variant="ghost" size="icon" aria-label="Delete live class" onClick={() => confirm("Delete?") && md.mutate({ kind: "live", id: x.id })}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>}
      {only !== "live" && <Card>
        <CardHeader><CardTitle className="text-base">Post an announcement</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1"><Label>Title</Label><Input value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} /></div>
          <div className="space-y-1"><Label>Message (Markdown)</Label><Textarea rows={5} value={a.body} onChange={(e) => setA({ ...a, body: e.target.value })} /></div>
          <Button disabled={!a.title || ma.isPending} onClick={() => ma.mutate()}>Post</Button>
          <div className="space-y-2 pt-2">
            {(q.data?.announcements ?? []).map((x: any) => (
              <div key={x.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
                <span className="flex-1">{x.title} · {new Date(x.created_at).toLocaleDateString()}</span>
                <Button variant="ghost" size="icon" aria-label="Delete announcement" onClick={() => confirm("Delete?") && md.mutate({ kind: "announcement", id: x.id })}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>}
    </div>
  );
}
