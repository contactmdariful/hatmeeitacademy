export const NOTICE_VERSION = 'support-privacy-2026-10-24';
export const CONSENT_NOTICE = 'Essential storage keeps your support conversation and security choices. Analytics shares page and contact-action data with Google Analytics/GTM. Advertising shares page and contact-action data with Meta, Google Ads and TikTok for measurement and ad optimization. Chat content and contact details are never included in support tracking. Change or withdraw your choices in Cookie settings.';
const REGULATED = new Set(['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']);
// Audience is Bangladesh: the choice box only appears for visitors positively identified in the EU/UK/EEA/CH.
export function requiresConsent(region: string) { return REGULATED.has(region); }
export function categoryAllowed(region: string, choice?: boolean) { return choice ?? !requiresConsent(region); }
export type PrivacyChoice = { analytics: boolean; advertising: boolean; region: string; version: string; at: string };