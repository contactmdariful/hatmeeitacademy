import { studentRouteGuard } from "@/lib/student-route-guard";
import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { myAccessQuery } from "@/lib/access.functions";
import { lq } from "@/lib/lms.functions";
import { learnq } from "@/lib/learning.functions";
import { studentFeedQuery, wishlistQuery } from "@/lib/student.functions";
import { StudentWorkspace } from "@/components/student/StudentWorkspace";
export const Route = createFileRoute("/_authenticated/dashboard_/wishlist")({
  beforeLoad: studentRouteGuard,
 head:()=>seoHead({title:"Wishlist",description:"Your Hatmee courses, progress, live classes and learning activity.",path:"/dashboard/wishlist",noindex:true}),
 loader:({context})=>Promise.all([context.queryClient.ensureQueryData(myAccessQuery()),context.queryClient.ensureQueryData(lq.myCourses()),context.queryClient.ensureQueryData(learnq.certificates()),context.queryClient.ensureQueryData(learnq.assignments()),context.queryClient.ensureQueryData(studentFeedQuery()),context.queryClient.ensureQueryData(wishlistQuery())]),
 component:()=> <StudentWorkspace view="wishlist" />,
});
