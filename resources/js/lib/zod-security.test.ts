// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { signUpSchema } from './validation';
import { buildSchema, RESOURCES } from './cms-config';
import { contactSchema } from './contact-rules';

describe('patched Zod collection validation', () => {
  it('rejects an oversized constrained array before parsing elements', () => {
    const element = vi.fn((v: string) => v);
    const schema = z.array(z.string().transform(element)).max(2);
    expect(schema.safeParse(['a', 'b', 'c']).success).toBe(false);
    expect(element).not.toHaveBeenCalled();
  });
  it('preserves CMS unknown-field stripping and defaults', () => {
    const row = buildSchema(RESOURCES.pages).parse({ title: 'Page', slug: 'example', status: 'draft', extra: 'ignored' });
    expect(row['body']).toBe('');
    expect(row).not.toHaveProperty('extra');
  });
  it('keeps arbitrary CMS record keys valid with explicit key/value schemas', () => {
    expect(z.record(z.string(), z.unknown()).parse({ title: 'Page', metadata: null })).toEqual({ title: 'Page', metadata: null });
  });
  it('preserves contact defaults without changing category validation', () => {
    const row = contactSchema.parse({ name: 'Visitor', email: 'visitor@example.com', message: 'Course enquiry' });
    expect(row.phone).toBe('');
    expect(row.category).toBe('general');
    expect(contactSchema.safeParse({ ...row, category: 'admin' }).success).toBe(false);
  });
  it('form resolver normalizes valid signup input without making network requests', async () => {
    const resolver = zodResolver(signUpSchema);
    const result = await resolver({ fullName: ' Visitor ', email: ' VISITOR@example.com ', phone: '+8801712345678', password: 'example-pass' }, undefined, { fields: {}, shouldUseNativeValidation: false });
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({ fullName: 'Visitor', email: 'visitor@example.com', phone: '01712345678', password: 'example-pass' });
  });
});