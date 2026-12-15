export const REPORT_ONLY_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline' https:",
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https:",
  "media-src 'self' blob: https:",
  "form-action 'self' https:",
  "frame-ancestors 'self' https://lovable.dev https://*.lovable.dev https://*.lovable.app",
].join('; ');

export function secureResponse(response: Response): Response {
  // WebSocket upgrade responses are host-specific and must not be reconstructed.
  if (response.status === 101) return response;
  const h = new Headers(response.headers);
  if (!h.has('x-content-type-options')) h.set('x-content-type-options','nosniff');
  if (!h.has('referrer-policy')) h.set('referrer-policy','strict-origin-when-cross-origin');
  if (!h.has('permissions-policy')) h.set('permissions-policy','camera=(), microphone=(), geolocation=()');
  if (!h.has('strict-transport-security')) h.set('strict-transport-security','max-age=31536000; includeSubDomains');
  if ((h.get('content-type') ?? '').includes('text/html')) {
    if (!h.has('content-security-policy-report-only')) h.set('content-security-policy-report-only', REPORT_ONLY_CSP);
    if (response.status >= 500) h.set('cache-control','no-store');
    else if (!h.has('cache-control')) h.set('cache-control','no-cache, must-revalidate');
  }
  // Pass the body stream through unchanged: no buffering/compression/cookie rewriting.
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}

export function safeIntegrationFailure(provider: string): string {
  const messages: Record<string,string> = {
    email:'Email test failed. Check the SMTP host, port, encryption, username and password.',
    sms:'SMS test failed. Check the saved key, sender ID, recipient and provider status.',
    bkash:'bKash test failed. Check the saved credentials, environment and provider status.',
    paystation:'PayStation test failed. Check the saved credentials, environment and provider status.',
    meta:'Meta test failed. Check the saved token, pixel ID and test-event code.',
    tiktok:'TikTok test failed. Check the saved token, pixel ID and test-event code.',
  };
  return messages[provider] ?? 'Integration test failed. Check the saved configuration and provider status.';
}
