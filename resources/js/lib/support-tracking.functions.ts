import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
export const reportWhatsAppClick = createServerFn({ method: 'POST' }).inputValidator((i: unknown) => z.object({ eventId: z.string().uuid() }).parse(i)).handler(async ({ data }) => {
  const s = await import('./server/live-support.server'); s.privateChatRequest(true); await s.throttle('contact');
  await (await import('./server/support-tracking.server')).reportSupportContact('whatsapp_click', data.eventId);
  return { recorded: true };
});