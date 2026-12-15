import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bookmark, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteNote, fmtTime, saveNote, sq } from "@/lib/study.functions";

/** Private notes for a lesson. Notes taken while a video plays keep the timestamp — click it to jump back. */
export function LessonNotes({ lessonId, getTime, seek }: { lessonId: string; getTime?: () => number; seek?: (s: number) => void }) {
  const q = useQuery(sq.notes(lessonId));
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [stamp, setStamp] = useState(true);
  const refresh = () => qc.invalidateQueries({ queryKey: ["me", "notes", lessonId] });
  const add = useMutation({
    mutationFn: () => saveNote({ lessonId, body, position: stamp && getTime ? Math.floor(getTime()) : null }),
    onSuccess: () => { setBody(""); void refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({ mutationFn: (id: string) => deleteNote(id), onSuccess: () => void refresh() });
  return (
    <div className="space-y-4">
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }}>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a note for yourself… (only you can see it)" maxLength={5000} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={add.isPending || !body.trim()}>{add.isPending && <Loader2 className="animate-spin" />}Save note</Button>
          {getTime && <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" checked={stamp} onChange={(e) => setStamp(e.target.checked)} className="accent-primary" />Attach the current video time</label>}
        </div>
      </form>
      {q.isLoading ? <Loader2 className="animate-spin" /> : q.data?.length ? (
        <ul className="space-y-2">
          {q.data.map((n) => (
            <li key={n.id} className="flex gap-3 rounded-xl border border-border bg-card p-3 text-sm">
              {n.position !== null ? <button type="button" onClick={() => seek?.(n.position!)} className="flex h-fit shrink-0 items-center gap-1 rounded-md bg-primary/10 px-2 py-1 font-mono text-xs text-primary hover:bg-primary/20" title="Jump to this moment"><Bookmark className="h-3 w-3" />{fmtTime(n.position)}</button> : null}
              <p className="flex-1 whitespace-pre-wrap">{n.body}</p>
              <button type="button" aria-label="Delete note" onClick={() => del.mutate(n.id)} className="h-fit text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">No notes yet for this lesson.</p>}
    </div>
  );
}
