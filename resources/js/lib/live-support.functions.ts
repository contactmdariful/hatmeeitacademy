import { createServerFn } from '@tanstack/react-start';
import { chatMessageSchema, recoverySchema } from './live-support-rules';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const readStudentChat = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await (await import('./server/access.server')).requireStudent(context);
  const { data: ticket, error } = await context.supabase.from('support_tickets').select('id,ticket_number,status,customer_seen_at,last_activity_at').eq('user_id', context.userId).eq('intake', 'live_chat').maybeSingle();
  if (error) throw new Error('Conversation unavailable.');
  if (!ticket) return null;
  const { data: messages, error: messageError } = await context.supabase.from('ticket_messages').select('id,body,is_staff,created_at').eq('ticket_id', ticket.id).eq('is_internal', false).order('created_at').limit(500);
  if (messageError) throw new Error('Messages unavailable.');
  return { ticket, messages: messages ?? [] };
});
export const sendStudentChat = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => chatMessageSchema.parse(i)).handler(async ({ data, context }) => {
    await (await import('./server/access.server')).requireStudent(context);
    const s = await import('./server/live-support.server');
    s.privateChatRequest(true); await s.requireChatEnabled(); await s.throttle('send', context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: existing } = await context.supabase.from('support_tickets').select('id').eq('intake', 'live_chat').eq('user_id', context.userId).maybeSingle();
    const { error } = await supabaseAdmin.rpc('support_student_send', { _user: context.userId, _body: data.body, _message: data.messageId });
    if (error) throw new Error('Your message could not be saved. Please retry.');
    if (!existing) await (await import('./server/support-tracking.server')).reportSupportContact('chat_started', data.messageId);
    return { recoveryCode: null };
  });

export const readGuestChat = createServerFn({ method: 'GET' }).handler(async () => {
  const s = await import('./server/live-support.server');
  s.privateChatRequest();
  const access = await s.guestAccess();
  return access ? s.guestThread(access.ticketId) : null;
});
export const sendGuestChat = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => chatMessageSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import('./server/live-support.server');
    s.privateChatRequest(true);
    await s.requireChatEnabled();
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const access = await s.guestAccess();
    await s.throttle(access ? 'send' : 'start', access?.hash);
    if (access) {
      const { error } = await supabaseAdmin.rpc('support_guest_send', { _token: access.hash, _body: data.body, _message: data.messageId });
      if (error) throw new Error('Your message could not be saved. Please retry.');
      return { thread: await s.guestThread(access.ticketId), recoveryCode: null };
    }
    const token = s.guestToken();
    const recoveryCode = s.secretCode();
    // Set the capability before starting storage so a retry stays bound to this browser.
    s.rememberGuest(token);
    const { data: id, error } = await supabaseAdmin.rpc('support_guest_start', { _token: await s.digest(token), _recovery: await s.digest(recoveryCode), _body: data.body, _message: data.messageId, _name: data.name, _email: data.email });
    if (error || !id) throw new Error('Your conversation could not be started. Please retry.');
    await (await import('./server/support-tracking.server')).reportSupportContact('chat_started', data.messageId);
    s.rememberGuest(token);
    return { thread: await s.guestThread(id), recoveryCode };
  });
export const recoverGuestChat = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => recoverySchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import('./server/live-support.server');
    s.privateChatRequest(true);
    await s.throttle('recover');
    await s.throttle('recover-code', await s.digest(data.code));
    const token = s.secretCode();
    const recoveryCode = s.secretCode();
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: id, error } = await supabaseAdmin.rpc('support_guest_recover', { _recovery: await s.digest(data.code), _newtoken: await s.digest(token), _newrecovery: await s.digest(recoveryCode) });
    if (error || !id) throw new Error('Conversation unavailable. Check your recovery code.');
    s.rememberGuest(token);
    return { thread: await s.guestThread(id), recoveryCode };
  });