
export const contactPageDefaults = {
  eyebrow: "CONTACT HATMEE IT ACADEMY",
  title: "Let’s start a conversation.",
  intro: "Have a question about learning, enrolment or business support? We’re here to help you take the next step.",
  form_title: "Send us a message", form_intro: "Tell us what you have in mind.",
  details_title: "Get in touch", details_intro: "Choose the way that works best for you.",
  email_label: "Email us", phone_label: "Call us", whatsapp_label: "Chat on WhatsApp", address_label: "Our address",
  name_label: "Full name", name_placeholder: "Your full name",
  email_field_label: "Email address", email_placeholder: "you@example.com",
  phone_field_label: "Phone number (optional)", phone_placeholder: "Your mobile number",
  category_label: "How can we help?", message_label: "Your message", message_placeholder: "Tell us about your question…",
  submit_label: "Send message", sending_label: "Sending…",
  privacy_note: "Please don’t include passwords, payment PINs or card details.",
  support_title: "Already learning with us?", support_text: "For help with your learning or account, contact student support.", support_button: "Student support",
  success_title: "Your message has been received", success_text: "Your enquiry is saved for our team.", reference_label: "Your reference", another_label: "Send another message",
  seo_title: "Contact us", seo_description: "Get in touch with Hatmee IT Academy for courses, enrolment, membership and student support.",
  category_general: "General enquiry", category_courses: "Course information", category_enrollment: "Enrolment", category_payments: "Payments", category_membership: "Membership", category_technical: "Technical support",
};
export type ContactPageContent = typeof contactPageDefaults;
export type ContactPageKey = keyof ContactPageContent;
// Same rules as contactPageSchema.partial() (see contact-page-schema.ts), hand-rolled so the
// contact route's <head> doesn't pull zod into the entry bundle.
export function resolveContactPage(value: unknown): ContactPageContent {
  const content = { ...contactPageDefaults };
  if (!value || typeof value !== "object" || Array.isArray(value)) return content;
  const src = value as Record<string, unknown>;
  const next: Partial<ContactPageContent> = {};
  for (const key of Object.keys(content) as ContactPageKey[]) {
    const raw = src[key];
    if (raw === undefined) continue;
    if (typeof raw !== "string") return content;
    const text = raw.trim();
    if (text.length < 1 || text.length > 1200) return content;
    next[key] = text;
  }
  return Object.assign(content, next);
}
export const contactPageGroups: { title: string; fields: ContactPageKey[] }[] = [
  { title: "Page introduction", fields: ["eyebrow", "title", "intro"] },
  { title: "Contact information", fields: ["details_title", "details_intro", "email_label", "phone_label", "whatsapp_label", "address_label"] },
  { title: "Message form", fields: ["form_title", "form_intro", "name_label", "name_placeholder", "email_field_label", "email_placeholder", "phone_field_label", "phone_placeholder", "category_label", "message_label", "message_placeholder", "submit_label", "sending_label", "privacy_note"] },
  { title: "Inquiry categories", fields: ["category_general", "category_courses", "category_enrollment", "category_payments", "category_membership", "category_technical"] },
  { title: "Student support", fields: ["support_title", "support_text", "support_button"] },
  { title: "Confirmation", fields: ["success_title", "success_text", "reference_label", "another_label"] },
  { title: "Search engine text", fields: ["seo_title", "seo_description"] },
];