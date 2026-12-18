// Pure tracking rules shared by the browser loader and the server senders.

/** Events the learning platform reports. Purchase is fired only after a verified payment. */
export type TrackEvent = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Lead" | "Purchase" | "CompleteRegistration" | "Search" | "AddPaymentInfo" | "Contact";

/** GA4 event names for each platform event. */
export const GA4_EVENT: Record<TrackEvent, string> = {
  PageView: "page_view",
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Lead: "generate_lead",
  Purchase: "purchase",
  CompleteRegistration: "sign_up",
  Search: "search",
  AddPaymentInfo: "add_payment_info",
  Contact: "contact",
};

/** TikTok standard event names (VideoPlay has no standard event and is custom everywhere). */
export const TIKTOK_EVENT: Record<TrackEvent, string> = {
  PageView: "ViewContent", // unused: PageView uses ttq.page()
  ViewContent: "ViewContent",
  AddToCart: "AddToCart",
  InitiateCheckout: "InitiateCheckout",
  Lead: "SubmitForm",
  Purchase: "CompletePayment",
  CompleteRegistration: "CompleteRegistration",
  Search: "Search",
  AddPaymentInfo: "AddPaymentInfo",
  Contact: "Contact",
};

/**
 * Super Admin and Staff accounts never produce ad/audience events — browsing the
 * site while signed in to manage it must not pollute Pixel/Ads audiences or counts.
 * Mentors and students are real visitors and stay measurable.
 */
export function staffTrackingBlocked(accessType: string | null | undefined): boolean {
  return accessType === "super_admin" || accessType === "staff";
}

/** Browser funnel events the server also relays to Meta CAPI (same event id → Meta deduplicates). Purchase is excluded: it is sent only from verified payments. */
export const RELAYED_EVENTS = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Lead", "CompleteRegistration", "Search", "AddPaymentInfo", "Contact"] as const;
export type RelayedEvent = (typeof RELAYED_EVENTS)[number];
export function isRelayedEvent(name: string): name is RelayedEvent {
  return (RELAYED_EVENTS as readonly string[]).includes(name);
}
