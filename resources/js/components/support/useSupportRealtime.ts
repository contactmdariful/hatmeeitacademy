import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useSupportRealtime(ticketId?: string, guest = false, enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => { void qc.invalidateQueries({ queryKey: ['live-support'] }); void qc.invalidateQueries({ queryKey: ['support', 'ticket'] }); void qc.invalidateQueries({ queryKey: ['admin', 'tickets'] }); };
    if (guest) {
      if (!ticketId) return;
      const stream = new EventSource('/api/public/support/events');
      stream.addEventListener('refresh', refresh);
      return () => stream.close();
    }
    const channel = supabase.channel(`support-updates-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ticket_messages', ...(ticketId ? { filter: `ticket_id=eq.${ticketId}` } : {}) }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets', ...(ticketId ? { filter: `id=eq.${ticketId}` } : {}) }, refresh).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [ticketId, guest, enabled, qc]);
}