import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { NOTICE_VERSION } from './consent-rules';

/** Visitor country from the edge request (Cloudflare header or worker cf object); 'XX' when unknown. */
export const visitRegion = createServerFn({ method: 'GET' }).handler(async () => {
  const { getRequest } = await import('@tanstack/react-start/server');
  const req = getRequest();
  const raw = req.headers.get('cf-ipcountry') ?? req.headers.get('x-vercel-ip-country') ?? (req as unknown as { cf?: { country?: string } }).cf?.country ?? 'XX';
  return /^[A-Z0-9]{2}$/.test(raw) ? raw : 'XX';
});

export const savePrivacyChoice = createServerFn({ method: 'POST' })
  .inputValidator((i: unknown) => z.object({ analytics: z.boolean(), advertising: z.boolean() }).parse(i))
  .handler(async ({ data }) => {
    const s = await import('./server/live-support.server'); s.privateChatRequest(true);
    const { getCookie, setCookie, getRequest } = await import('@tanstack/react-start/server');
    let visitor = getCookie('hatmee-privacy');
    if (!visitor || !/^[a-f0-9]{64}$/.test(visitor)) visitor = s.secretCode();
    setCookie('hatmee-privacy', visitor, { httpOnly: true, secure: new URL(getRequest().url).protocol === 'https:', sameSite: 'strict', path: '/', maxAge: 365 * 86400 });
    const region = (getRequest().headers.get('cf-ipcountry') ?? getRequest().headers.get('x-vercel-ip-country') ?? 'XX');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('visitor_consent').insert({ visitor_hash: await s.digest(visitor), ...data, region, notice_version: NOTICE_VERSION });
    if (error) throw new Error('Your preferences could not be saved.');
    return { ...data, region, version: NOTICE_VERSION, at: new Date().toISOString() };
  });