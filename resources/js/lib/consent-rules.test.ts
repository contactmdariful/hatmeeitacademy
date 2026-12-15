import { describe, expect, it } from 'vitest';
import { categoryAllowed, requiresConsent } from './consent-rules';
describe('regional support privacy', () => {
  it('blocks unanswered advertising in consent regions', () => expect(categoryAllowed('GB')).toBe(false));
  it('allows unknown region (Bangladesh audience)', () => expect(categoryAllowed('XX')).toBe(true));
  it('permits ordinary tracking elsewhere', () => expect(categoryAllowed('BD')).toBe(true));
  it('never overrides refusal outside consent regions', () => expect(categoryAllowed('BD', false)).toBe(false));
  it('keeps separate advertising and analytics answers', () => { expect(categoryAllowed('FR', true)).toBe(true); expect(categoryAllowed('FR', false)).toBe(false); });
  it('does not require consent for Tor/unknown', () => expect(requiresConsent('T1')).toBe(false));
});