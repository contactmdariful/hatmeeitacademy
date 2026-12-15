import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { saveSupportConfig, supportConfig } from '@/lib/live-support-admin.functions';
import { toast } from 'sonner';

export function SupportSettings() {
  const q = useQuery({ queryKey: ['public', 'support-config'], queryFn: () => supportConfig() });
  const save = useServerFn(saveSupportConfig);
  const [enabled, setEnabled] = useState(true);
  const [number, setNumber] = useState('');
  const [message, setMessage] = useState('');
  const [delivery, setDelivery] = useState<'direct' | 'gtm'>('direct');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) { setEnabled(q.data.enabled); setNumber(q.data.whatsapp_number); setMessage(q.data.whatsapp_message); setDelivery(q.data.ga4_delivery === 'gtm' ? 'gtm' : 'direct'); } }, [q.data]);
  return <section className="space-y-4 border-t border-border pt-6"><h2 className="text-lg font-semibold">Support settings</h2><div className="flex items-center gap-3"><Switch id="live-enabled" checked={enabled} onCheckedChange={setEnabled} /><Label htmlFor="live-enabled">Live chat enabled</Label></div><div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="wa-number">WhatsApp number (country code, digits only)</Label><Input id="wa-number" value={number} onChange={e => setNumber(e.target.value)} /></div><div><Label>Support GA4 delivery</Label><Select value={delivery} onValueChange={v => setDelivery(v === 'gtm' ? 'gtm' : 'direct')}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="direct">Direct GA4</SelectItem><SelectItem value="gtm">GTM only</SelectItem></SelectContent></Select></div></div><Label htmlFor="wa-message">WhatsApp message</Label><Textarea id="wa-message" value={message} maxLength={500} onChange={e => setMessage(e.target.value)} /><Button disabled={busy} onClick={async () => { setBusy(true); try { await save({ data: { enabled, whatsapp_number: number, whatsapp_message: message, ga4_delivery: delivery } }); await q.refetch(); toast.success('Support settings saved'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Not saved'); } finally { setBusy(false); } }}>Save support settings</Button></section>;
}