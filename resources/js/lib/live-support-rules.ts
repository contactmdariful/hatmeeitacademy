import { z } from 'zod';

export const chatMessageSchema = z.object({
  body: z.string().trim().min(1).max(5000),
  messageId: z.string().uuid(),
  name: z.string().trim().max(100).default(''),
  email: z.union([z.literal(''), z.string().email().max(255)]).default(''),
  website: z.string().max(0).default(''),
});
export const recoverySchema = z.object({ code: z.string().regex(/^[a-f0-9]{64}$/) });
export function whatsappLink(number: string, message: string): string | null {
  if (!/^[1-9]\d{7,14}$/.test(number)) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
export function assignedChatAccess(assignedTo: string | null, userId: string, supervisor: boolean) {
  return supervisor || assignedTo === userId;
}