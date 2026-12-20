import { z } from "zod";

export const STAFF_ENROLLMENT_KEY = "staff_enrollment";
const phoneChannel = z.object({ enabled: z.boolean(), numbers: z.array(z.string().trim().min(1).max(30)).max(10), message: z.string().max(4000) });
export const staffEmailSchema = z.object({
  enabled: z.boolean(),
  whatsapp: phoneChannel.optional(),
  sms: phoneChannel.optional(),
  ready: z.object({ email: z.boolean(), sms: z.boolean(), whatsapp: z.boolean() }).optional(),
  recipients: z.array(z.string().trim().email().max(255).toLowerCase()).transform((emails) => [...new Set(emails)]),
  subject: z.string().trim().min(1).max(300),
  message: z.string().trim().min(1).max(20000),
}).refine((v) => !v.enabled || v.recipients.length > 0, "Add at least one recipient before enabling alerts.");
export type StaffEmailConfig = z.infer<typeof staffEmailSchema>;
export const STAFF_EMAIL_DEFAULTS: StaffEmailConfig = {
  enabled: false, recipients: [], subject: "New enrollment — {{item}}",
  message: "A student has enrolled.\n\nStudent: {{student_name}}\nEmail: {{student_email}}\nCourse: {{item}}\nEnrollment type: {{source}}\n\nView enrollments: {{url}}\n\n— Hatmee IT Academy",
};

export function readStaffEmailConfig(row: { subject: string; body: string; is_active: boolean } | null): StaffEmailConfig {
  if (!row) return { ...STAFF_EMAIL_DEFAULTS, recipients: [] };
  const body: unknown = JSON.parse(row.body);
  if (!body || typeof body !== "object") throw new Error("Invalid staff email settings.");
  return staffEmailSchema.parse({ ...body, subject: row.subject, enabled: row.is_active });
}

export function staffEnrollmentEligible(enrollment: { status: string; expires_at: string | null } | null, now = Date.now()): boolean {
  return !!enrollment && enrollment.status === "active" && (!enrollment.expires_at || new Date(enrollment.expires_at).getTime() > now);
}

export function staffEnrollmentEventKey(id: string, recipient: string): string {
  return `staff_enrollment:${id}:${recipient.trim().toLowerCase()}`;
}