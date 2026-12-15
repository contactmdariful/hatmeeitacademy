import { Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BookOpen, Loader2, Newspaper, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { pq } from "@/lib/public.functions";

/** Instant search panel opened from the header; results appear while typing, no page change. */
export function HeaderSearch({ trigger }: { trigger: "icon" | "row" }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  useEffect(() => { const t = setTimeout(() => setQ(term.trim()), 250); return () => clearTimeout(t); }, [term]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { data, isFetching } = useQuery({ ...pq.search(q), enabled: open && q.length >= 2, placeholderData: keepPreviousData });
  const courses = q.length >= 2 ? data?.courses ?? [] : [];
  const posts = q.length >= 2 ? data?.posts ?? [] : [];
  const close = () => { setOpen(false); setTerm(""); setQ(""); };

  return (
    <>
      {trigger === "icon" ? (
        <Button variant="ghost" size="icon" aria-label="Search" onClick={() => setOpen(true)} className="rounded-full border border-border/60 text-muted-foreground hover:border-primary/40 hover:text-primary">
          <Search className="h-4 w-4" />
        </Button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 border-b border-border/60 py-3.5 text-left text-base font-medium text-foreground/90 hover:text-primary">
          <Search className="h-4 w-4" />Search
        </button>
      )}
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
          <DialogTitle className="sr-only">Search courses and articles</DialogTitle>
          <form
            onSubmit={(e) => { e.preventDefault(); const first = courses[0]; if (first) { navigate({ to: "/courses/$slug", params: { slug: first.slug } }); close(); } }}
            className="flex items-center gap-3 border-b border-border px-4"
          >
            <Search className="h-5 w-5 shrink-0 text-primary" />
            <input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search courses and articles…" aria-label="Search" className="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground" />
            {isFetching && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
          </form>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {q.length < 2 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">Type at least 2 letters to search.</p>}
            {q.length >= 2 && !isFetching && !courses.length && !posts.length && <p className="px-3 py-8 text-center text-sm text-muted-foreground">No results for “{q}”.</p>}
            {courses.length > 0 && <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Courses</p>}
            {courses.map((c) => (
              <Link key={c.id} to="/courses/$slug" params={{ slug: c.slug }} onClick={close} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-primary/10">
                {c.cover_url ? <img src={c.cover_url} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md icon-warm"><BookOpen className="h-4 w-4 text-primary" /></span>}
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{c.title}</span>{c.subtitle && <span className="block truncate text-xs text-muted-foreground">{c.subtitle}</span>}</span>
              </Link>
            ))}
            {posts.length > 0 && <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Articles</p>}
            {posts.map((p) => (
              <Link key={p.id} to="/blog/$slug" params={{ slug: p.slug }} onClick={close} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-primary/10">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md icon-warm"><Newspaper className="h-4 w-4 text-primary" /></span>
                <span className="truncate text-sm font-medium">{p.title}</span>
              </Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
