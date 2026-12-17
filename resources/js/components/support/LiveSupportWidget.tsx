import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFloatingBottomInset } from '@/components/site/useFloatingBottomInset';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { MessageCircle, Send, X, RotateCcw, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { readGuestChat, recoverGuestChat, sendGuestChat } from '@/lib/live-support.functions';
import { readStudentChat, sendStudentChat } from '@/lib/live-support.functions';
import { myAccessQuery } from '@/lib/access.functions';
import { supportConfig } from '@/lib/live-support-admin.functions';
import { whatsappLink } from '@/lib/live-support-rules';
import { useSupportRealtime } from './useSupportRealtime';
import { supabase } from '@/integrations/supabase/client';
import { trackSupportContact } from '@/components/site/Tracking';
import { reportWhatsAppClick } from '@/lib/support-tracking.functions';
import { permission } from '@/lib/browser-consent';

export function LiveSupportWidget() {
  const qc = useQueryClient();
  const bottomInset = useFloatingBottomInset();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [recovery, setRecovery] = useState('');
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  useEffect(() => { const update = () => setOffline(!navigator.onLine); update(); window.addEventListener('online', update); window.addEventListener('offline', update); return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); }; }, []);
  const pendingId = useRef<string | null>(null);
  const send = useServerFn(sendGuestChat);
  const studentSend = useServerFn(sendStudentChat);
  const recover = useServerFn(recoverGuestChat);
  const reportWhatsApp = useServerFn(reportWhatsAppClick);
  const session = useQuery({ queryKey: ['live-support', 'session'], queryFn: async () => (await supabase.auth.getSession()).data.session?.user.id ?? null, enabled: open });
  const access = useQuery({ ...myAccessQuery(), enabled: open && !!session.data, retry: false });
  const student = access.data?.roles.includes('student') ?? false;
  const config = useQuery({ queryKey: ['public', 'support-config'], queryFn: () => supportConfig() });
  const wa = config.data ? whatsappLink(config.data.whatsapp_number, config.data.whatsapp_message) : null;
  const thread = useQuery({ queryKey: ['live-support', student ? 'student' : 'guest'], queryFn: async () => student ? readStudentChat() : readGuestChat(), enabled: open, refetchInterval: open ? 15000 : false, retry: 1 });
  useSupportRealtime(thread.data?.ticket.id, !student, open);
  useEffect(() => { try { setBody(sessionStorage.getItem('hatmee-chat-draft') ?? ''); } catch { /* essential storage may be blocked */ } }, []);
  const changeBody = (value: string) => { setBody(value); pendingId.current = null; try { sessionStorage.setItem('hatmee-chat-draft', value); } catch { /* draft stays in memory */ } };
  const submit = async () => {
    if (!body.trim() || busy || offline) return;
    setBusy(true); setError('');
    pendingId.current ??= crypto.randomUUID();
    try {
      const input = { body, messageId: pendingId.current, name, email, website: '' };
      const result = await (student ? studentSend({ data: input }) : send({ data: input }));
      if ('thread' in result) qc.setQueryData(['live-support', 'guest'], result.thread);
      if (result.recoveryCode) setRecoveryCode(result.recoveryCode);
      if (!thread.data) trackSupportContact('chat_started', pendingId.current, config.data?.ga4_delivery === 'gtm' ? 'gtm' : 'direct');
      changeBody('');
      await thread.refetch();
    } catch (e) { setError(e instanceof Error ? e.message : 'Message not saved. Please retry.'); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    setBusy(true); setError('');
    try { const result = await recover({ data: { code: recovery.trim() } }); qc.setQueryData(['live-support', 'guest'], result.thread); setRecoveryCode(result.recoveryCode); setRecovery(''); setRecovering(false); await thread.refetch(); }
    catch { setError('Conversation unavailable. Check your recovery code.'); }
    finally { setBusy(false); }
  };
  return <div style={{ '--support-bottom-inset': `${bottomInset}px` } as CSSProperties} className="fixed bottom-[calc(var(--support-bottom-inset)+max(1.25rem,env(safe-area-inset-bottom)))] left-4 z-40 max-w-[calc(100vw-2rem)]">
    {open && <section role="dialog" aria-label="Hatmee support" className="mb-3 flex max-h-[min(650px,calc(100dvh-var(--support-bottom-inset)-max(1.25rem,env(safe-area-inset-bottom))-140px))] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xl">
      <div className="flex items-center justify-between border-b border-border p-4"><h2 className="font-semibold">Hatmee support</h2><Button variant="ghost" size="icon" aria-label="Close support" onClick={() => setOpen(false)}><X className="size-4" /></Button></div>
      <>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          <p className="text-xs text-muted-foreground">{offline ? 'You are offline. Your draft stays on this device.' : config.data?.online ? 'Support is available' : 'Support is offline. Leave a message and we’ll reply here.'}</p>
          {thread.isPending && <p className="text-sm text-muted-foreground">Loading conversation…</p>}
          {thread.error && <p role="alert" className="text-sm text-destructive">Support is temporarily unavailable. Your draft is not sent.</p>}
          {thread.data?.messages.map(message => <div key={message.id} className={`rounded-lg p-3 text-sm ${message.is_staff ? 'bg-muted' : 'bg-primary-soft'}`}><p className="mb-1 text-xs text-muted-foreground">{message.is_staff ? 'Hatmee support' : 'You'}</p><p className="whitespace-pre-wrap break-words">{message.body}</p><time className="mt-2 block text-xs text-muted-foreground">{new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>)}
          {recoveryCode && <div className="border-t border-border pt-3"><p className="text-xs text-muted-foreground">Private recovery code</p><Input aria-label="Your recovery code" readOnly value={recoveryCode} className="mt-2 font-mono text-xs" /><Button variant="ghost" size="sm" onClick={() => void navigator.clipboard.writeText(recoveryCode).catch(() => setError('Select and copy your recovery code.'))}><Copy className="mr-2 size-3" />Copy code</Button></div>}
          {recovering && <div className="space-y-2"><Input aria-label="Recovery code" value={recovery} onChange={e => setRecovery(e.target.value)} /><Button disabled={busy} onClick={() => void restore()}>Restore chat</Button></div>}
        </div>
        <div className="space-y-3 border-t border-border p-4">
          {!thread.data && <div className="grid grid-cols-2 gap-2"><Input aria-label="Name optional" placeholder="Name (optional)" value={name} maxLength={100} onChange={e => setName(e.target.value)} /><Input type="email" aria-label="Email optional" placeholder="Email (optional)" value={email} onChange={e => setEmail(e.target.value)} /></div>}
          <Textarea aria-label="Your message" placeholder="Your message" maxLength={5000} value={body} onChange={e => changeBody(e.target.value)} className="min-h-20" />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex items-center justify-between"><Button variant="ghost" size="icon" aria-label="Recover conversation" title="Recover conversation" onClick={() => setRecovering(!recovering)}><RotateCcw className="size-4" /></Button><Button disabled={busy || !body.trim() || offline} onClick={() => void submit()}><Send className="mr-2 size-4" />{busy ? 'Saving…' : 'Send'}</Button></div>
        </div>
      </>
    </section>}
    <TooltipProvider delayDuration={150}>
      <div className={`flex w-fit flex-col items-center gap-2.5 ${open ? "" : "max-lg:[body:has(.checkout-form)_&]:hidden"}`}>
        <Tooltip><TooltipTrigger asChild><span className="inline-flex rounded-full" tabIndex={!wa ? 0 : undefined}>
          <Button size="icon" variant="outline" aria-label="Open WhatsApp" disabled={!wa} className="size-12 rounded-full border-success/40 bg-card text-success shadow-lg transition-transform hover:scale-105 hover:bg-card hover:text-success motion-reduce:transform-none disabled:opacity-60" onClick={() => { if (wa) { window.open(wa, '_blank', 'noopener,noreferrer'); const id = crypto.randomUUID(); trackSupportContact('whatsapp_click', id, config.data?.ga4_delivery === 'gtm' ? 'gtm' : 'direct'); if (permission('advertising') || permission('analytics')) void reportWhatsApp({ data: { eventId: id } }).catch(() => {}); } }}>
            <svg viewBox="0 0 24 24" fill="currentColor" className="size-6" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.5 4.1 1.6 5.9L0 24l6.4-1.7c1.7.9 3.6 1.4 5.6 1.4h.1c6.5 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.1-3.5-8.3ZM12 21.7c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.8 1 1-3.7-.2-.4a9.8 9.8 0 1 1 8.4 4.7Zm5.4-7.3c-.3-.1-1.8-.9-2.1-1-.3-.1-.5-.1-.7.2-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.6l-.9-2.1c-.2-.5-.4-.5-.7-.5h-.6c-.2 0-.6.1-.8.4-.3.3-1.1 1-1.1 2.5s1.1 2.9 1.3 3.1c.2.2 2.1 3.3 5.1 4.6.7.3 1.3.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.2-.6-.4Z" /></svg>
          </Button>
        </span></TooltipTrigger><TooltipContent side="top">{wa ? 'WhatsApp' : 'WhatsApp unavailable'}</TooltipContent></Tooltip>
        <Tooltip><TooltipTrigger asChild><span className="inline-flex rounded-full" tabIndex={!config.data?.enabled ? 0 : undefined}>
          <Button size="icon" aria-label={open ? 'Hide live chat' : 'Open live chat'} aria-expanded={open} disabled={!config.data?.enabled && !open} className="size-12 rounded-full shadow-lg transition-transform hover:scale-105 motion-reduce:transform-none" onClick={() => setOpen(!open)}>{open ? <X className="size-5" /> : <MessageCircle className="size-6" />}</Button>
        </span></TooltipTrigger><TooltipContent side="top">{open ? 'Close live chat' : config.data?.enabled ? 'Live Chat' : 'Live Chat unavailable'}</TooltipContent></Tooltip>
      </div>
    </TooltipProvider>
  </div>;
}