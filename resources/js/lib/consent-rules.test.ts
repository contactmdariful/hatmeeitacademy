import { describe, expect, it } from 'vitest';
import { categoryAllowed, requiresConsent } from './consent-rules';
describe('regional support privacy', () => {
  it('blocks unanswered advertising in consent regions', () => expect(categoryAllowed('GB')).toBe(false));
  it('blocks unknown region', () => expect(categoryAllowed('XX')).toBe(false));
  it('permits ordinary tracking elsewhere', () => expect(categoryAllowed('BD')).toBe(true));
  it('never overrides refusal outside consent regions', () => expect(categoryAllowed('BD', false)).toBe(false));
  it('keeps separate advertising and analytics answers', () => { expect(categoryAllowed('FR', true)).toBe(true); expect(categoryAllowed('FR', false)).toBe(false); });
  it('falls back conservatively for Tor', () => expect(requiresConsent('T1')).toBe(true));
});