import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus, Images, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadImage } from "@/lib/media.functions";
import { normalizeImageMime } from '@/lib/media-rules';
import { MediaPicker } from './MediaPicker';

const MAX = 10 * 1024 * 1024;

export async function uploadMedia(file: File): Promise<string> {
  const mime = normalizeImageMime(file.type);
  if (mime && !["image/jpeg", "image/png", "image/gif", "image/webp"].includes(mime)) throw new Error("Please choose an image file");
  if (file.size > MAX) throw new Error("Image must be under 10 MB");
  const data = new FormData();
  data.set("file", file);
  return uploadImage({ data });
}

export function ImageField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const [busy, setBusy] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const qc = useQueryClient();
  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      onChange(await uploadMedia(f));
      qc.invalidateQueries({ queryKey: ["admin", "media"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      {value && (
        <div className="relative inline-block">
          <img src={value} alt="" className="h-24 rounded-md border border-border object-cover" />
          <Button type="button" size="icon" variant="destructive" disabled={busy} onClick={() => onChange("")} className="absolute -right-2 -top-2 h-6 w-6 rounded-full" aria-label="Remove image"><X className="h-3 w-3" /></Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Input id={id} disabled={busy} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Upload or paste an https:// link" className="min-w-0 flex-1 basis-full sm:basis-40" />
        <Button type="button" variant="outline" disabled={busy} onClick={() => setLibraryOpen(true)}><Images className="mr-1 h-4 w-4" />Media library</Button>
        <Button type="button" variant="outline" disabled={busy} asChild>
          <label className="cursor-pointer">
            <ImagePlus className="mr-1 h-4 w-4" />{busy ? "Checking / uploading…" : "Upload"}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp" disabled={busy} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void onFile(file); }} />
          </label>
        </Button>
      </div>
      <MediaPicker open={libraryOpen} onOpenChange={setLibraryOpen} onSelect={onChange} />
    </div>
  );
}
