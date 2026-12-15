import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ImageIcon, Search } from 'lucide-react';
import { listMedia } from '@/lib/cms.functions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export function MediaPicker({ open, onOpenChange, onSelect }: { open: boolean; onOpenChange: (open: boolean) => void; onSelect: (url: string) => void }) {
  const load = useServerFn(listMedia);
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: ['admin', 'media'], queryFn: () => load(), enabled: open });
  const files = (query.data ?? []).filter(file => file.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-3xl">
      <DialogTitle>Choose an image</DialogTitle>
      <DialogDescription>Media library</DialogDescription>
      <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search images" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search images" className="pl-9" /></div>
      {query.isPending ? <p role="status" className="py-10 text-center text-muted-foreground">Loading images…</p>
        : query.isError ? <div role="alert" className="py-8 text-center"><p className="text-destructive">Could not load images.</p><Button type="button" variant="outline" onClick={() => query.refetch()}>Try again</Button></div>
        : files.length === 0 ? <div className="py-10 text-center text-muted-foreground"><ImageIcon className="mx-auto mb-3 h-8 w-8" />{search ? 'No matching images.' : 'No images yet.'}</div>
        : <div className="grid max-h-[55dvh] auto-rows-max grid-cols-2 items-start gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
          {files.map(file => <Button type="button" variant="outline" key={file.name} aria-label={`Select ${file.name}`} className="h-auto min-w-0 flex-col gap-0 overflow-hidden p-0" onClick={() => { onSelect(file.url); onOpenChange(false); }}>
            <img src={file.url} alt="" loading="lazy" className="aspect-square w-full shrink-0 object-contain bg-muted" />
            <span className="w-full shrink-0 truncate p-2 text-xs" title={file.name}>{file.name}</span>
          </Button>)}
        </div>}
    </DialogContent>
  </Dialog>;
}