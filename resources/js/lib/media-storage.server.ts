import { safeMediaPath } from './media-rules';

type MediaObject = { id?: string | null; name: string; metadata?: { size?: number } | null; created_at?: string | null };
type Storage = {
  list: (folder: string, options: { limit: number; offset: number; sortBy: { column: string; order: string } }) => Promise<{ data: MediaObject[] | null; error: unknown }>;
  download: (path: string) => Promise<{ data: Blob | null; error: unknown }>;
  upload: (path: string, bytes: Uint8Array, options: { contentType: string; upsert: false }) => Promise<{ error: unknown }>;
};
export async function mediaObjects(storage: Pick<Storage, 'list'>) {
  const rows: MediaObject[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await storage.list('uploads', { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error('Could not load media. Please try again.');
    rows.push(...(data ?? []).filter(row => row.id && safeMediaPath(`uploads/${row.name}`)));
    if (!data || data.length < 100) return rows;
  }
}
export async function imageHash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
// Exact bytes, not names or visual similarity. No overwrites or legacy renames.
export async function storeOrReuseImage(storage: Storage, bytes: Uint8Array, mime: string): Promise<string> {
  const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
  const extension = extensions[mime];
  if (!extension) throw new Error('Unsupported image');
  const hash = await imageHash(bytes);
  const path = `uploads/sha256-${hash}.${extension}`;
  const objects = await mediaObjects(storage);
  for (const object of objects) {
    if (object.metadata?.size !== bytes.byteLength) continue;
    const { data, error } = await storage.download(`uploads/${object.name}`);
    if (error || !data) throw new Error('Could not check existing image. Please try again.');
    if (data.size === bytes.byteLength && await imageHash(new Uint8Array(await data.arrayBuffer())) === hash) return `/media/uploads/${object.name}`;
  }
  const { error } = await storage.upload(path, bytes, { contentType: mime, upsert: false });
  if (error) {
    // A concurrent upload may have won. Accept only verified identical bytes.
    const existing = await storage.download(path);
    if (existing.error || !existing.data || existing.data.size !== bytes.byteLength || await imageHash(new Uint8Array(await existing.data.arrayBuffer())) !== hash) {
      throw new Error('Upload failed. Please try again.');
    }
  }
  return `/media/${path}`;
}