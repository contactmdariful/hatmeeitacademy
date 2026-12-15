import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteMedia, listMedia } from "@/lib/cms.functions";
import { uploadMedia } from "@/components/admin/ImageField";
import { seoHead } from "@/lib/seo";

const mediaQuery = () => queryOptions({ queryKey: ["admin", "media"], queryFn: () => listMedia() });

export const Route = createFileRoute("/_authenticated/admin/media")({
  head: () => seoHead({ title: "Media library", description: "Manage official Hatmee IT Academy images and uploads.", path: "/admin/media", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(mediaQuery()),
  errorComponent: ({ error }) => <p className="text-sm text-destructive">{error instanceof Error ? error.message : "Could not load"}</p>,
  component: MediaPage,
});

function MediaPage() {
  const { data } = useSuspenseQuery(mediaQuery());
  const qc = useQueryClient();
  const del = useServerFn(deleteMedia);
  const [busy, setBusy] = useState(false);
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) await uploadMedia(f);
      toast.success("Images ready");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["admin", "media"] });
    }
  };
  const delM = useMutation({
    mutationFn: (name: string) => del({ data: { name } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "media"] }); toast.success("Deleted"); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl font-bold">Media library</h1><p className="text-sm text-muted-foreground">Images up to 10 MB.</p></div>
        <Button asChild disabled={busy}>
          <label className="cursor-pointer"><Upload className="mr-1 h-4 w-4" />{busy ? "Checking / uploading…" : "Upload images"}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp" disabled={busy} multiple className="hidden" onChange={(e) => { const files = e.target.files; void onFiles(files); e.target.value = ''; }} />
          </label>
        </Button>
      </div>
      {data.length === 0 ? (
        <p className="mt-10 rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No images yet.</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {data.map((f) => (
            <div key={f.name} className="overflow-hidden rounded-lg border border-border bg-card">
              <img src={f.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              <div className="flex justify-between p-2">
                <Button size="icon" variant="ghost" aria-label="Copy link" onClick={() => { navigator.clipboard.writeText(f.url); toast.success("Link copied"); }}><Copy className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => confirm("Delete this image?") && delM.mutate(f.name)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
