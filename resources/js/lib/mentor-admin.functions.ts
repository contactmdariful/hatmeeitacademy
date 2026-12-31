import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Admin mentor directory. Handler: app/Rpc/Handlers/MentorAdminHandlers.php. */
export type MentorRow = {
  id: string; name: string; slug: string; headline: string; photo_url: string | null; expertise: string; published: boolean; has_login: boolean;
  courses: { id: string; title: string; status: string }[]; students: number; earned: number | null; paid: number | null; due: number | null;
};
export const adminMentorDirectory = () => rpc<{ mentors: MentorRow[]; canMoney: boolean }>("lib/mentor-admin.functions:adminMentorDirectory", {});
export const mentorq = { directory: () => queryOptions({ queryKey: ["admin", "mentor-directory"], queryFn: adminMentorDirectory }) };
