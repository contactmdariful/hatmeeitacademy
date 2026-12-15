import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

/** Searchable checkbox list (courses / bundles). */
export function MultiPick({ items, value, onChange, label }: { items: { id: string; title: string; hint?: string }[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  const [q, setQ] = useState("");
  const shown = items.filter((i) => i.title.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{label}</span><span className="text-xs text-muted-foreground">{value.length} selected</span></div>
    {items.length > 8 && <Input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />}
    <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
      {shown.map((i) => <label key={i.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"><Checkbox checked={value.includes(i.id)} onCheckedChange={() => toggle(i.id)} /><span className="flex-1">{i.title}</span>{i.hint && <span className="text-xs text-muted-foreground">{i.hint}</span>}</label>)}
      {!shown.length && <p className="p-2 text-xs text-muted-foreground">Nothing found.</p>}
    </div>
  </div>;
}
