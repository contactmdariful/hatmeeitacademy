import { describe, expect, it } from 'vitest';
import { assignedChatAccess, chatMessageSchema, recoverySchema, whatsappLink } from './live-support-rules';

describe('live support boundaries', () => {
  it('rejects an unrelated staff account', () => expect(assignedChatAccess('staff-a', 'staff-b', false)).toBe(false));
  it('permits assigned staff', () => expect(assignedChatAccess('staff-a', 'staff-a', false)).toBe(true));
  it('permits a verified supervisor', () => expect(assignedChatAccess(null, 'admin', true)).toBe(true));
  it('does not invent WhatsApp configuration', () => expect(whatsappLink('', '')).toBeNull());
  it('encodes the configured WhatsApp message', () => expect(whatsappLink('8801700000000', 'Course & help')).toBe('https://wa.me/8801700000000?text=Course%20%26%20help'));
  it('rejects message spam honeypots', () => expect(chatMessageSchema.safeParse({ body: 'hello', messageId: '11111111-1111-4111-8111-111111111111', website: 'spam' }).success).toBe(false));
  it('rejects empty messages', () => expect(chatMessageSchema.safeParse({ body: ' ', messageId: '11111111-1111-4111-8111-111111111111' }).success).toBe(false));
  it('rejects ticket numbers as recovery credentials', () => expect(recoverySchema.safeParse({ code: 'CHAT-123' }).success).toBe(false));
});