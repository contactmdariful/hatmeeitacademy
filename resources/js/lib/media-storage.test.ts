// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { imageHash, mediaObjects, storeOrReuseImage } from './media-storage.server';
const bytes = new Uint8Array([1, 2, 3]);
const storage = { list: vi.fn(), download: vi.fn(), upload: vi.fn() };
beforeEach(() => { vi.resetAllMocks(); storage.list.mockResolvedValue({ data: [], error: null }); storage.upload.mockResolvedValue({ error: null }); });
it('reuses identical legacy image without a write or rename', async () => {
  storage.list.mockResolvedValue({ data: [{ id: 'old', name: 'old.png', metadata: { size: 3 } }], error: null });
  storage.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
  expect(await storeOrReuseImage(storage, bytes, 'image/png')).toBe('/media/uploads/old.png');
  expect(storage.upload).not.toHaveBeenCalled();
});
it('different bytes with the same size are not duplicates', async () => {
  storage.list.mockResolvedValue({ data: [{ id: 'old', name: 'old.png', metadata: { size: 3 } }], error: null });
  storage.download.mockResolvedValue({ data: new Blob([new Uint8Array([3, 2, 1])]), error: null });
  expect(await storeOrReuseImage(storage, bytes, 'image/png')).toBe(`/media/uploads/sha256-${await imageHash(bytes)}.png`);
  expect(storage.upload).toHaveBeenCalledTimes(1);
});
it('same content has a deterministic no-overwrite destination for concurrent requests', async () => {
  storage.upload.mockResolvedValue({ error: { statusCode: '409' } });
  storage.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
  const results = await Promise.all([storeOrReuseImage(storage, bytes, 'image/png'), storeOrReuseImage(storage, bytes, 'image/png')]);
  expect(results[0]).toBe(results[1]);
  expect(storage.upload.mock.calls[0]?.[2]).toEqual({ contentType: 'image/png', upsert: false });
});
it('upload error cannot reuse differing or unreadable content', async () => {
  storage.upload.mockResolvedValue({ error: {} });
  storage.download.mockResolvedValue({ data: new Blob([new Uint8Array([3, 2, 1])]), error: null });
  await expect(storeOrReuseImage(storage, bytes, 'image/png')).rejects.toThrow('Upload failed');
});
it('listing failure blocks upload rather than guessing no duplicate exists', async () => {
  storage.list.mockResolvedValue({ data: null, error: {} });
  await expect(storeOrReuseImage(storage, bytes, 'image/png')).rejects.toThrow('Could not load media');
  expect(storage.upload).not.toHaveBeenCalled();
});
it('paginates beyond former 200-image limit without exposing unsafe paths', async () => {
  const batch = Array.from({ length: 100 }, (_, i) => ({ id: String(i), name: `${i}.png` }));
  storage.list.mockResolvedValueOnce({ data: batch, error: null }).mockResolvedValueOnce({ data: batch, error: null }).mockResolvedValueOnce({ data: [{ id: '201', name: 'last.png' }, { id: 'bad', name: '../private' }], error: null });
  expect(await mediaObjects(storage)).toHaveLength(201);
  expect(storage.list.mock.calls[2]?.[1].offset).toBe(200);
});