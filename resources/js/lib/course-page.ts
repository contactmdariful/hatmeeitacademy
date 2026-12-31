import { rpc } from "@/shims/rpc";
import {
  Award, BadgeCheck, BookOpen, Bot, CalendarDays, Camera, CheckCircle2, ClipboardList, Clock, Code2, FileText, Gift, Globe, Headset,
  HelpCircle, Megaphone, MessageCircle, MonitorPlay, Package, PenTool, Rocket, Search, ShieldCheck, ShoppingCart, Smartphone, Target,
  TrendingUp, Truck, UserCheck, Users, Video, Wallet, Zap,
} from "lucide-react";

export const ICONS = {
  check: CheckCircle2, award: Award, badge: BadgeCheck, book: BookOpen, bot: Bot, calendar: CalendarDays, camera: Camera, list: ClipboardList,
  clock: Clock, code: Code2, file: FileText, gift: Gift, globe: Globe, headset: Headset, help: HelpCircle, megaphone: Megaphone,
  message: MessageCircle, play: MonitorPlay, package: Package, pen: PenTool, rocket: Rocket, search: Search, shield: ShieldCheck,
  cart: ShoppingCart, phone: Smartphone, target: Target, chart: TrendingUp, truck: Truck, mentor: UserCheck, users: Users, video: Video,
  wallet: Wallet, zap: Zap,
};

export type PageItem = { icon: string; title: string; text: string };
export type SectionType = "pains" | "outcomes" | "method" | "guarantee" | "cards" | "steps" | "checklist" | "modules" | "curriculum" | "mentor" | "text" | "faq" | "offer";
export type PageSection = { id: string; type: SectionType; enabled: boolean; title: string; subtitle: string; text: string; image: string; items: PageItem[] };
export type PageDesign = {
  enabled: boolean;
  hero: { headline: string; subheadline: string; cta: string; stats: PageItem[]; includes: PageItem[] };
  sections: PageSection[];
};

type Fields = { subtitle?: string; text?: string; image?: string; item?: { title: string; text?: string; icon?: boolean } };
export const SECTION_TYPES: Record<SectionType, { label: string; fields: Fields }> = {
  pains: { label: "সমস্যার তালিকা", fields: { subtitle: "ছোট লেখা", text: "নিচের সমাধানের লাইন", item: { title: "সমস্যা", text: "বিস্তারিত", icon: true } } },
  outcomes: { label: "Course শেষে যা পাবেন", fields: { subtitle: "ছোট লেখা", text: "নিচের লেখা", item: { title: "কী পাবে", text: "এক লাইনে বিস্তারিত", icon: true } } },
  method: { label: "যেভাবে শেখানো হয় (৩টা ধাপ)", fields: { subtitle: "ছোট লেখা", item: { title: "ধাপের নাম", text: "বিস্তারিত", icon: true } } },
  guarantee: { label: "Money back guarantee", fields: { subtitle: "Title-এর নিচের লাইন", item: { title: "শর্ত" } } },
  cards: { label: "Icon card (support ইত্যাদি)", fields: { subtitle: "ছোট লেখা", text: "নিচের লেখা", item: { title: "Card-এর নাম", text: "বিস্তারিত", icon: true } } },
  steps: { label: "ধাপে ধাপে (১, ২, ৩…)", fields: { subtitle: "ছোট লেখা", text: "নিচের লেখা", item: { title: "ধাপ", text: "বিস্তারিত (না দিলেও হবে)" } } },
  checklist: { label: "Tick list (কাদের জন্য, কী লাগবে)", fields: { subtitle: "ছোট লেখা", text: "নিচের লেখা", item: { title: "লাইন" } } },
  modules: { label: "Module list (নিজে লেখা)", fields: { subtitle: "ছোট লেখা", item: { title: "Module-এর নাম", text: "বিস্তারিত" } } },
  curriculum: { label: "Curriculum (course-এর আসল lesson থেকে)", fields: { subtitle: "ছোট লেখা" } },
  mentor: { label: "Mentor", fields: { subtitle: "Mentor-এর নাম", text: "পরিচয় ও অভিজ্ঞতা", image: "Mentor-এর ছবি", item: { title: "ছোট ট্যাগ (যেমন Meta Ads)" } } },
  text: { label: "লেখা + ছবি (refund ইত্যাদি)", fields: { text: "লেখা", image: "ছবি (না দিলেও হবে)" } },
  faq: { label: "প্রশ্ন-উত্তর (FAQ)", fields: { item: { title: "প্রশ্ন", text: "উত্তর" } } },
  offer: { label: "Offer box (price + Enroll)", fields: { subtitle: "ছোট লেখা", text: "Button-এর নিচের ছোট লাইন", item: { title: "কী কী থাকছে" } } },
};

export const newId = () => Math.random().toString(36).slice(2, 10);
const sec = (type: SectionType, title: string, p: Partial<PageSection> = {}): PageSection => ({ id: newId(), type, enabled: true, title, subtitle: "", text: "", image: "", items: [], ...p });
const it = (title: string, text = "", icon = "check"): PageItem => ({ icon, title, text });
export const newSection = (type: SectionType) => sec(type, "");

/** Starting layout for a course that has no design yet; every word is editable. */
export function starterDesign(): PageDesign {
  return {
    enabled: false,
    hero: { headline: "", subheadline: "", cta: "এখনই এনরোল করুন", stats: [], includes: [] },
    sections: [
      sec("cards", "আপনিও কি এই সমস্যাগুলোর মুখোমুখি?", { items: [it("সমস্যা ১", "এখানে লিখুন", "help")] }),
      sec("cards", "এই course-এ যা শিখবেন", { items: [it("বিষয় ১", "এখানে লিখুন", "target")] }),
      sec("steps", "যেভাবে শেখানো হবে", { items: [it("ধাপ ১")] }),
      sec("curriculum", "Course curriculum"),
      sec("checklist", "এই course কাদের জন্য?", { items: [it("লাইন ১")] }),
      sec("mentor", "আপনার mentor"),
      sec("text", "Refund policy"),
      sec("faq", "সচরাচর জিজ্ঞাসা", { items: [it("প্রশ্ন ১", "উত্তর")] }),
      sec("offer", "আজই শুরু করুন"),
    ],
  };
}

export const saveCoursePage = (id: string, design: PageDesign) => rpc("lib/course-page.functions:save", { id, design }) as Promise<PageDesign>;
