export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export function rasterMime(bytes: Uint8Array): string | null {
  const matches = (offset: number, values: number[]) => values.every((v, i) => bytes[offset + i] === v);
  if (bytes.length >= 24 && matches(0, [137,80,78,71,13,10,26,10]) && matches(12, [73,72,68,82])) return 'image/png';
  if (bytes.length >= 4 && matches(0, [255,216,255]) && bytes.some((v, i) => i >= 3 && v === 255 && bytes[i + 1] === 217)) return 'image/jpeg';
  if (bytes.length >= 14 && (matches(0,[71,73,70,56,55,97]) || matches(0,[71,73,70,56,57,97])) && bytes.includes(59, 13)) return 'image/gif';
  if (bytes.length >= 16 && matches(0,[82,73,70,70]) && matches(8,[87,69,66,80]) && (matches(12,[86,80,56,32]) || matches(12,[86,80,56,76]) || matches(12,[86,80,56,88]))) return 'image/webp';
  return null;
}
export function validateRaster(bytes: Uint8Array, declaredMime: string): string {
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Invalid image size');
  const detected = rasterMime(bytes);
  const normalized = normalizeImageMime(declaredMime);
  if (!detected || (normalized && detected !== normalized)) throw new Error('Unsupported or mismatched image');
  return detected;
}
export function normalizeImageMime(mime: string): string {
  const value = mime.toLowerCase().split(';')[0]?.trim() ?? '';
  if (['image/jpg', 'image/pjpeg'].includes(value)) return 'image/jpeg';
  if (value === 'image/x-png') return 'image/png';
  return value === 'application/octet-stream' ? '' : value;
}
export function canUpload(permissions: readonly string[]): boolean {
  return permissions.includes('cms.edit') || permissions.includes('courses.update');
}
export function needsCmsPublisher(operation: 'INSERT'|'UPDATE'|'DELETE', before: Record<string,unknown>|null, after: Record<string,unknown>|null): boolean {
  // Matches existing adminDelete: all deletion requires publication permission.
  if (operation === 'DELETE') return true;
  return before?.['status'] === 'published' || after?.['status'] === 'published';
}
export function safeMediaPath(path: string): boolean {
  return /^uploads\/[\w.-]+$/.test(path) && !['.', '..'].includes(path.slice(8));
}
export function rasterHeaders(mime: string): Record<string,string> {
  if (!['image/png','image/jpeg','image/gif','image/webp'].includes(mime)) throw new Error('Unsupported image');
  return {
    'content-type': mime,
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
    'cache-control': 'public, max-age=31536000, immutable',
  };
}
