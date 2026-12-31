import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Coupons, bundles, reviews and abandoned-order reminders. Handlers: app/Rpc/Handlers/CommerceHandlers.php. */
const id = (fn: string) => `lib/commerce.functions:${fn}`;

export type CouponCheck = { code: string; original: number; discount: number; final: number; label: string };
export type Coupon = {
  id: string; code: string; description: string | null; type: "percent" | "fixed"; value: number; applies_to: "all" | "courses" | "bundles";
  course_ids: string[]; bundle_ids: string[]; min_amount: number | null; max_discount: number | null; max_uses: number | null; per_user_limit: number;
  used_count: number; starts_at: string | null; ends_at: string | null; is_active: boolean; redemptions: number; total_discount: number;
};
export type BundleCourse = { id: string; title: string; slug: string; cover_url: string | null; price: number; status: string };
export type Bundle = {
  id: string; title: string; slug: string; subtitle: string | null; description: string | null; cover_url: string | null; price: number; sale_price: number | null;
  access_days: number | null; status: "draft" | "published" | "archived"; sort_order: number; courses: BundleCourse[]; worth: number; sales?: number; owned_course_ids?: string[];
};
export type Review = { id: string; rating: number; body: string | null; reply: string | null; created_at: string; name: string; avatar_url: string | null };
export type CourseReviews = { count: number; average: number | null; distribution: Record<string, number>; reviews: Review[] };
export type AdminReview = { id: string; rating: number; body: string | null; status: "pending" | "published" | "hidden"; reply: string | null; created_at: string; full_name: string; email: string; course_title: string; course_slug: string };
export type AbandonedSettings = { enabled: boolean; delay_minutes: number; channel: "sms" | "email" | "both"; sms_text: string; email_subject: string; email_body: string };
export type AbandonedOverview = {
  settings: AbandonedSettings; open: number; reminded: number; recovered: number;
  orders: { order_number: string; item_title: string; amount: string; created_at: string; reminder_sent_at: string | null; full_name: string; phone: string | null; email: string }[];
};
export type CheckoutResult = { url: string | null; orderNumber: string | null; free?: boolean };

export const checkCoupon = (d: { code: string; courseId?: string; bundleId?: string }) => rpc<CouponCheck>(id("checkCoupon"), d);
export const startPurchase = (d: { gateway: "bkash" | "paystation"; courseId?: string; bundleId?: string; couponCode?: string }) => rpc<CheckoutResult>("lib/payments.functions:startCheckout", d);

export const listBundles = () => rpc<Bundle[]>(id("listBundles"));
export const getBundle = (slug: string) => rpc<Bundle | null>(id("getBundle"), { slug });
export const courseReviews = (courseId: string) => rpc<CourseReviews>(id("courseReviews"), { courseId });
export const myReview = (courseId: string) => rpc<{ id: string; rating: number; body: string | null; status: string; reply: string | null } | null>(id("myReview"), { courseId });
export const submitReview = (d: { courseId: string; rating: number; body: string }) => rpc<{ ok: true; status: string }>(id("submitReview"), d);

export const adminCoupons = () => rpc<{ coupons: Coupon[]; courses: { id: string; title: string }[]; bundles: { id: string; title: string }[] }>(id("adminCoupons"));
export const saveCoupon = (d: Partial<Coupon>) => rpc<{ id: string }>(id("saveCoupon"), d);
export const deleteCoupon = (couponId: string) => rpc<{ ok: true; deactivated?: boolean }>(id("deleteCoupon"), { id: couponId });
export const adminBundles = () => rpc<{ bundles: Bundle[]; courses: { id: string; title: string; price: number }[] }>(id("adminBundles"));
export const saveBundle = (d: Partial<Bundle> & { course_ids: string[] }) => rpc<{ id: string }>(id("saveBundle"), d);
export const deleteBundle = (bundleId: string) => rpc<{ ok: true; archived?: boolean }>(id("deleteBundle"), { id: bundleId });
export const adminReviews = (status: string, courseId?: string) => rpc<{ reviews: AdminReview[]; counts: Record<"pending" | "published" | "hidden", number>; auto_publish: boolean }>(id("adminReviews"), { status, courseId });
export const moderateReview = (d: { id?: string; status?: string; reply?: string; delete?: boolean; setting?: "auto_publish"; value?: boolean }) => rpc<{ ok: true }>(id("moderateReview"), d);
export const abandonedOverview = () => rpc<AbandonedOverview>(id("abandonedOverview"));
export const saveAbandonedSettings = (d: AbandonedSettings) => rpc<{ ok: true }>(id("saveAbandonedSettings"), d);

export const cq2 = {
  bundles: () => queryOptions({ queryKey: ["public", "bundles"], queryFn: listBundles, staleTime: 60_000 }),
  bundle: (slug: string) => queryOptions({ queryKey: ["public", "bundle", slug], queryFn: () => getBundle(slug), staleTime: 30_000 }),
  reviews: (courseId: string) => queryOptions({ queryKey: ["public", "course-reviews", courseId], queryFn: () => courseReviews(courseId), staleTime: 60_000 }),
  myReview: (courseId: string) => queryOptions({ queryKey: ["me", "review", courseId], queryFn: () => myReview(courseId) }),
  adminCoupons: () => queryOptions({ queryKey: ["admin", "coupons"], queryFn: adminCoupons }),
  adminBundles: () => queryOptions({ queryKey: ["admin", "bundles"], queryFn: adminBundles }),
  adminReviews: (status: string, courseId?: string) => queryOptions({ queryKey: ["admin", "reviews", status, courseId ?? "all"], queryFn: () => adminReviews(status, courseId) }),
  abandoned: () => queryOptions({ queryKey: ["admin", "abandoned"], queryFn: abandonedOverview }),
};
