import { categoryAllowed, type PrivacyChoice } from './consent-rules';
export const PRIVACY_KEY = 'hatmee-privacy-choice';
let region = 'XX';
export function setVisitRegion(value: string) { region = value; }
export function privacyChoice(): PrivacyChoice | undefined {
  try { const value = JSON.parse(localStorage.getItem(PRIVACY_KEY) ?? 'null'); if (value && typeof value.analytics === 'boolean' && typeof value.advertising === 'boolean') return value; } catch { /* conservatively unresolved */ }
  return undefined;
}
export function permission(category: 'analytics' | 'advertising') {
  try {
    const legacy = localStorage.getItem('hatmee-consent');
    if (legacy === 'denied' && !privacyChoice()) return false;
    return categoryAllowed(region, privacyChoice()?.[category]);
  } catch { return false; }
}
export async function resolveVisitRegion() {
  try {
    const r = await fetch('/cdn-cgi/trace', { signal: AbortSignal.timeout(2000) });
    const match = r.ok ? (await r.text()).match(/^loc=([A-Z0-9]{2})$/m) : null;
    region = match?.[1] ?? 'XX';
  } catch { region = 'XX'; }
  return region;
}