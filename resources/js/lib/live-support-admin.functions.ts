import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createPublicServerClient } from './server/public-client';

export const supportConfig = createServerFn({ method: 'GET' }).handler(async () => {
  const { data, error } = await createPublicServerClient().from('support_settings').select('enabled,whatsapp_number,whatsapp_message,ga4_delivery').eq('id', 1).single();
  if (error) throw new Error('Support configuration unavailable.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { count } = await supabaseAdmin.from('support_presence').select('user_id', { count: 'exact', head: true }).eq('available', true).gt('heartbeat_at', new Date(Date.now() - 90000).toISOString());
  return { ...data, online: !!count };
});
export const saveSupportConfig = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ enabled: z.boolean(), whatsapp_number: z.union([z.literal(''), z.string().regex(/^[1-9]\d{7,14}$/)]), whatsapp_message: z.string().max(500), ga4_delivery: z.enum(['direct', 'gtm']) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_permission', { _user_id: context.userId, _permission: 'settings.manage' });
    if (!allowed) throw new Error('Not allowed.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: saved, error } = await supabaseAdmin.from('support_settings').update(data).eq('id', 1).select('enabled,whatsapp_number,whatsapp_message,ga4_delivery').single();
    if (error) throw new Error('Settings not saved.');
    return saved;
  });
export const supportPresence = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ available: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_permission', { _user_id: context.userId, _permission: 'support.reply' });
    if (!allowed) throw new Error('Not allowed.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('support_presence').upsert({ user_id: context.userId, available: data.available, heartbeat_at: new Date().toISOString() });
    if (error) throw new Error('Availability not saved.');
    return { available: data.available };
  });
export const savedSupportReplies = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('support_saved_replies').select('id,title,body').order('title');
  if (error) throw new Error('Saved replies unavailable.');
  return data ?? [];
});
export const markSupportRead = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ ticketId: z.string().uuid() }).parse(i)).handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_permission', { _user_id: context.userId, _permission: 'support.view' });
    if (!allowed) throw new Error('Not allowed.');
    const { data: ticket } = await context.supabase.from('support_tickets').select('id').eq('id', data.ticketId).maybeSingle();
    if (!ticket) throw new Error('Conversation unavailable.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: saved, error } = await supabaseAdmin.from('support_tickets').update({ staff_seen_at: new Date().toISOString() }).eq('id', ticket.id).select('id,staff_seen_at').single();
    if (error) throw new Error('Read state not saved.');
    return saved;
  });
export const saveSupportReply = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ title: z.string().trim().min(1).max(100), body: z.string().trim().min(1).max(5000) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_permission', { _user_id: context.userId, _permission: 'support.reply' });
    if (!allowed) throw new Error('Not allowed.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: saved, error } = await supabaseAdmin.from('support_saved_replies').insert({ ...data, created_by: context.userId }).select('id,title,body').single();
    if (error) throw new Error('Reply not saved.');
    return saved;
  });