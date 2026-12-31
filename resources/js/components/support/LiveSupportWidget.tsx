import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFloatingBottomInset } from '@/components/site/useFloatingBottomInset';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { MessageCircle, Send, X, RotateCcw, Copy, Headset } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
  const [menu, setMenu] = useState(false);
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
  useEffect(() => { if (!menu) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); }; const away = (e: MouseEvent) => { if (!(e.target as Element | null)?.closest?.('.hm-care-fab, .hm-care-menu')) setMenu(false); }; window.addEventListener('keydown', esc); document.addEventListener('mousedown', away); return () => { window.removeEventListener('keydown', esc); document.removeEventListener('mousedown', away); }; }, [menu]);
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
    <div className={`relative flex w-fit flex-col items-start gap-3 ${open ? "" : "max-lg:[body:has(.checkout-form)_&]:hidden"}`}>
      {menu && !open && <div role="menu" aria-label="কাস্টমার কেয়ার" className="hm-care-menu flex w-[230px] max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-2xl border border-border bg-card p-2.5 shadow-xl">
        <p className="px-2 pt-1 text-xs font-medium text-muted-foreground">কীভাবে যোগাযোগ করতে চান?</p>
        <button type="button" role="menuitem" disabled={!config.data?.enabled} onClick={() => { setMenu(false); setOpen(true); }} className="flex items-center gap-3 rounded-xl bg-primary/10 px-3 py-2.5 text-left transition-colors hover:bg-primary/20 disabled:opacity-50">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><MessageCircle className="size-[18px]" /></span>
          <span className="min-w-0"><span className="block text-sm font-semibold">লাইভ চ্যাট</span><span className="block text-[11px] text-muted-foreground">{config.data?.enabled ? (config.data.online ? 'এখন অনলাইনে আছি' : 'মেসেজ রেখে যান, উত্তর দেব') : 'এখন বন্ধ আছে'}</span></span>
        </button>
        <button type="button" role="menuitem" disabled={!wa} onClick={() => { setMenu(false); if (wa) { window.open(wa, '_blank', 'noopener,noreferrer'); const id = crypto.randomUUID(); trackSupportContact('whatsapp_click', id, config.data?.ga4_delivery === 'gtm' ? 'gtm' : 'direct'); if (permission('advertising') || permission('analytics')) void reportWhatsApp({ data: { eventId: id } }).catch(() => {}); } }} className="flex items-center gap-3 rounded-xl bg-success/10 px-3 py-2.5 text-left transition-colors hover:bg-success/20 disabled:opacity-50">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success text-white"><svg viewBox="0 0 24 24" fill="currentColor" className="size-[18px]" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.5 4.1 1.6 5.9L0 24l6.4-1.7c1.7.9 3.6 1.4 5.6 1.4h.1c6.5 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.1-3.5-8.3ZM12 21.7c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.8 1 1-3.7-.2-.4a9.8 9.8 0 1 1 8.4 4.7Zm5.4-7.3c-.3-.1-1.8-.9-2.1-1-.3-.1-.5-.1-.7.2-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.6l-.9-2.1c-.2-.5-.4-.5-.7-.5h-.6c-.2 0-.6.1-.8.4-.3.3-1.1 1-1.1 2.5s1.1 2.9 1.3 3.1c.2.2 2.1 3.3 5.1 4.6.7.3 1.3.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.2-.6-.4Z" /></svg></span>
          <span className="min-w-0"><span className="block text-sm font-semibold">WhatsApp</span><span className="block text-[11px] text-muted-foreground">{wa ? 'WhatsApp-এ মেসেজ দিন' : 'এখন পাওয়া যাচ্ছে না'}</span></span>
        </button>
      </div>}
      <button type="button" aria-label={open || menu ? 'বন্ধ করুন' : 'কাস্টমার কেয়ার'} aria-expanded={open || menu} aria-haspopup="menu" onClick={() => { if (open) setOpen(false); else setMenu(m => !m); }} className="hm-care-fab group relative grid size-14 place-items-center rounded-full bg-gradient-cta text-primary-foreground shadow-glow transition-transform hover:scale-105 active:scale-95 motion-reduce:transform-none">
        {!open && !menu && <><span aria-hidden className="hm-care-ring absolute inset-0 rounded-full" /><span aria-hidden className="hm-care-ring hm-care-ring-2 absolute inset-0 rounded-full" /></>}
        {open || menu ? <X className="relative size-6" /> : <Headset className="hm-care-icon relative size-7" />}
        {!open && !menu && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-background bg-success" />}
      </button>
    </div>
  </div>;
}