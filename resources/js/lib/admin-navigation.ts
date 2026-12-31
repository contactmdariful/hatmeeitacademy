import { Download, LayoutDashboard, Settings, Users, ScrollText, ArrowLeft, LogOut, BookOpen, FolderTree, GraduationCap, FileText, Newspaper, Tags, Menu, HelpCircle, ArrowRightLeft, Image, Inbox, ListTree, UserCheck, Wallet, ClipboardCheck, CalendarClock, LifeBuoy, Crown, Send, BarChart3, HandCoins, Home, MessageSquareQuote, Phone, KeyRound, Mail, MessageSquare, CreditCard, Search, Bell, ShieldCheck, Activity, Cookie, Target, Music2, Eye, Facebook, TicketPercent, Layers, Star, ShoppingCart, BellRing, Clapperboard } from "lucide-react";
export type AdminItem = { to: string; label: string; icon: typeof Users; perm: string; exact?: boolean; resource?: string; hidden?: boolean };
export const adminItems: AdminItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard.view", exact: true },
  { to: "/admin/content/$resource", resource: "courses", label: "Courses", icon: BookOpen, perm: "courses.update" },
  { to: "/admin/curriculum", label: "Curriculum", icon: ListTree, perm: "courses.view", hidden: true },
  { to: "/admin/students", label: "Students", icon: Users, perm: "students.view" },
  { to: "/admin/enrollments", label: "Enrollments", icon: UserCheck, perm: "enrollments.view" },
  { to: "/admin/grading", label: "Assignments", icon: ClipboardCheck, perm: "learning.grade" },
  { to: "/admin/classroom", label: "Live classes", icon: CalendarClock, perm: "learning.announce" },
  { to: "/admin/exams", label: "Exams & question bank", icon: ClipboardCheck, perm: "mentor.curriculum.manage" },
  { to: "/admin/import-export", label: "Import & export", icon: Download, perm: "enrollments.manage" },
  { to: "/admin/analytics", label: "Learning analytics", icon: BarChart3, perm: "reports.view" },
  { to: "/admin/certificate", label: "Certificate design", icon: GraduationCap, perm: "settings.manage" },
  { to: "/admin/student-rules", label: "Student rules", icon: UserCheck, perm: "settings.manage" },
  { to: "/admin/errors", label: "Website errors", icon: ScrollText, perm: "settings.manage" },
  { to: "/admin/batches", label: "Batches & attendance", icon: CalendarClock, perm: "courses.view", hidden: true },
  { to: "/admin/payments", label: "Orders & payments", icon: Wallet, perm: "payments.view" },
  { to: "/admin/finance", label: "Finance & reports", icon: BarChart3, perm: "reports.view" },
  { to: "/admin/mentors", label: "Mentors", icon: GraduationCap, perm: "mentors.manage" },
  { to: "/admin/payouts", label: "Mentor payouts", icon: HandCoins, perm: "mentors.compensation.view" },
  { to: "/admin/support", label: "Support tickets", icon: LifeBuoy, perm: "support.view" },
  { to: "/admin/memberships", label: "Memberships", icon: Crown, perm: "memberships.manage" },
  { to: "/admin/coupons", label: "Coupons", icon: TicketPercent, perm: "courses.publish" },
  { to: "/admin/bundles", label: "Course bundles", icon: Layers, perm: "courses.update" },
  { to: "/admin/reviews", label: "Course reviews", icon: Star, perm: "courses.update" },
  { to: "/admin/unfinished-orders", label: "Unfinished orders", icon: ShoppingCart, perm: "payments.view", hidden: true },
  { to: "/admin/content/$resource", resource: "course_categories", label: "Course categories", icon: FolderTree, perm: "courses.update" },
  { to: "/admin/content/$resource", resource: "mentors", label: "Mentor editor", icon: GraduationCap, perm: "mentors.manage", hidden: true },
  { to: "/admin/homepage", label: "Homepage", icon: Home, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "testimonials", label: "Reviews & stories", icon: MessageSquareQuote, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "pages", label: "Pages", icon: FileText, perm: "cms.edit" },
  { to: "/admin/policies", label: "Policies", icon: ScrollText, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "blog_posts", label: "Blog posts", icon: Newspaper, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "blog_categories", label: "Blog categories", icon: Tags, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "nav_items", label: "Navigation", icon: Menu, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "faqs", label: "FAQs", icon: HelpCircle, perm: "cms.edit" },
  { to: "/admin/media", label: "Media", icon: Image, perm: "cms.edit" },
  { to: "/admin/content/$resource", resource: "contact_messages", label: "Contact messages", icon: Inbox, perm: "support.view" },
  { to: "/admin/access", label: "Users & roles", icon: Users, perm: "staff.permissions.manage" },
  { to: "/admin/settings", label: "Website & branding", icon: Settings, perm: "settings.manage" },
  { to: "/admin/contact-settings", label: "Contact settings", icon: Phone, perm: "settings.manage" },
  { to: "/admin/email-settings", label: "Email settings", icon: Mail, perm: "settings.manage" },
  { to: "/admin/sms-settings", label: "SMS settings", icon: MessageSquare, perm: "settings.manage" },
  { to: "/admin/campaigns", label: "Email & SMS campaigns", icon: Send, perm: "settings.manage" },
  { to: "/admin/study-reminders", label: "Study reminders", icon: BellRing, perm: "settings.manage" },
  { to: "/admin/video-hosting", label: "Video hosting", icon: Clapperboard, perm: "settings.manage" },
  { to: "/admin/payment-settings", label: "Payment settings", icon: CreditCard, perm: "settings.manage" },
  { to: "/admin/whatsapp", label: "WhatsApp", icon: MessageSquare, perm: "settings.manage" },
  { to: "/admin/seo-settings", label: "SEO settings", icon: Search, perm: "seo.manage" },
  { to: "/admin/content/$resource", resource: "redirects", label: "Redirects", icon: ArrowRightLeft, perm: "seo.manage" },
  { to: "/admin/notification-settings", label: "Notification settings", icon: Bell, perm: "settings.manage" },
  { to: "/admin/system", label: "Security & system", icon: ShieldCheck, perm: "settings.manage" },
  { to: "/admin/tracking/meta", label: "Meta tracking", icon: Facebook, perm: "settings.integrations.manage" },
  { to: "/admin/tracking/google", label: "Google tracking", icon: Target, perm: "settings.integrations.manage" },
  { to: "/admin/tracking/tiktok", label: "TikTok tracking", icon: Music2, perm: "settings.integrations.manage" },
  { to: "/admin/tracking/clarity", label: "Clarity (heatmaps)", icon: Eye, perm: "settings.integrations.manage" },
  { to: "/admin/tracking/events", label: "Events & diagnostics", icon: Activity, perm: "settings.integrations.manage" },
  { to: "/admin/tracking/consent", label: "Consent & privacy", icon: Cookie, perm: "settings.integrations.manage" },
  { to: "/admin/audit", label: "Audit log", icon: ScrollText, perm: "audit_logs.view" },
];

export type AdminBranch = { label: string; icon: typeof Users; keys: string[] };
export type AdminGroup = { label: string; icon: typeof Users; keys: string[]; children: AdminBranch[] };
// Two navigation levels only: main menu -> its pages. Each group holds one same-named branch.
export const adminGroups: AdminGroup[] = [
 { label: "Dashboard", icon: LayoutDashboard, keys: ["/admin"], children: [] },
 { label: "Course Management", icon: BookOpen, keys: [], children: [{ label: "Course Management", icon: BookOpen, keys: ["courses", "course_categories", "/admin/curriculum"] }] },
 { label: "Mentor Management", icon: GraduationCap, keys: [], children: [{ label: "Mentor Management", icon: GraduationCap, keys: ["/admin/mentors", "mentors", "/admin/payouts"] }] },
 { label: "Student Management", icon: Users, keys: [], children: [{ label: "Student Management", icon: Users, keys: ["/admin/students", "/admin/enrollments"] }] },
 { label: "Assignments & Quiz", icon: ClipboardCheck, keys: [], children: [{ label: "Assignments & Quiz", icon: ClipboardCheck, keys: ["/admin/grading", "/admin/exams"] }] },
 { label: "Live Classes", icon: CalendarClock, keys: [], children: [{ label: "Live Classes", icon: CalendarClock, keys: ["/admin/classroom", "/admin/batches"] }] },
 { label: "Orders & Payments", icon: Wallet, keys: [], children: [{ label: "Orders & Payments", icon: Wallet, keys: ["/admin/payments", "/admin/unfinished-orders", "/admin/finance"] }] },
 { label: "Sales & Marketing", icon: TicketPercent, keys: [], children: [{ label: "Sales & Marketing", icon: TicketPercent, keys: ["/admin/coupons", "/admin/bundles", "/admin/reviews"] }] },
 { label: "Membership Plans", icon: Crown, keys: [], children: [{ label: "Membership Plans", icon: Crown, keys: ["/admin/memberships"] }] },
 { label: "Support Tickets", icon: LifeBuoy, keys: [], children: [{ label: "Support Tickets", icon: LifeBuoy, keys: ["/admin/support", "contact_messages"] }] },
 { label: "Website Content", icon: Home, keys: [], children: [{ label: "Website Content", icon: Home, keys: ["/admin/homepage", "pages", "/admin/policies", "nav_items", "faqs", "testimonials", "/admin/media"] }] },
 { label: "Blog Management", icon: Newspaper, keys: [], children: [{ label: "Blog Management", icon: Newspaper, keys: ["blog_posts", "blog_categories"] }] },
 { label: "Users & Roles", icon: Users, keys: [], children: [{ label: "Users & Roles", icon: Users, keys: ["/admin/access", "/admin/audit"] }] },
 { label: "Analytics & Reports", icon: BarChart3, keys: [], children: [{ label: "Analytics & Reports", icon: BarChart3, keys: ["/admin/analytics", "/admin/import-export"] }] },
 { label: "Marketing & Tracking", icon: Send, keys: [], children: [{ label: "Marketing & Tracking", icon: Send, keys: ["/admin/tracking/meta", "/admin/tracking/google", "/admin/tracking/tiktok", "/admin/tracking/clarity", "/admin/tracking/events", "/admin/tracking/consent"] }] },
 { label: "Settings", icon: Settings, keys: [], children: [{ label: "Settings", icon: Settings, keys: ["/admin/settings", "/admin/contact-settings", "/admin/email-settings", "/admin/sms-settings", "/admin/whatsapp", "/admin/campaigns", "/admin/study-reminders", "/admin/video-hosting", "/admin/certificate", "/admin/student-rules", "/admin/errors", "/admin/payment-settings", "/admin/seo-settings", "redirects", "/admin/notification-settings", "/admin/system"] }] },
];
export const groupKeys = (group: AdminGroup) => [...group.keys, ...group.children.flatMap(branch => branch.keys)];
export function visibleAdminGroups(permissions: string[]) {
 const items = visibleAdminItems(permissions);
 const visible = new Set(items.map(item => item.resource || item.to));
 return adminGroups.map(group => ({ ...group, keys: group.keys.filter(key => visible.has(key)), children: group.children.map(branch => ({ ...branch, keys: branch.keys.filter(key => visible.has(key)) })).filter(branch => branch.keys.length > 0) })).filter(group => group.keys.length > 0 || group.children.length > 0);
}
export function adminBreadcrumbs(path: string, permissions: string[]) {
 const item = visibleAdminItems(permissions).find(item => adminItemActive(item, path));
 if (!item) return [];
 const key = item.resource || item.to;
 const group = visibleAdminGroups(permissions).find(group => groupKeys(group).includes(key));
 const branch = group?.children.find(branch => branch.keys.includes(key));
 return [...(group && group.label !== item.label ? [group.label] : []), ...(branch && branch.label !== item.label && branch.label !== group?.label ? [branch.label] : []), item.label, ...(path !== adminItemPath(item) ? [item.resource === "courses" ? path.endsWith("/new") ? "New course" : "Edit course" : path.endsWith("/new") ? "New" : "Edit"] : [])];
}
export const adminItemActive = (item: AdminItem, path: string) => path === adminItemPath(item) || (Boolean(item.resource) && (path === `${adminItemPath(item)}/new` || (path.startsWith(`${adminItemPath(item)}/`) && /^[^/]+\/edit$/.test(path.slice(adminItemPath(item).length + 1))))) || (item.to === "/admin/policies" && /^\/admin\/policies\/[^/]+\/edit$/.test(path));
export const adminItemPath = (item: AdminItem) => item.resource ? `/admin/content/${item.resource}` : item.to;
export const visibleAdminItems = (permissions: string[]) => adminItems.filter((item) => permissions.includes(item.perm));
