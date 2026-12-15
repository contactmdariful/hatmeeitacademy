import { studentRouteGuard } from "@/lib/student-route-guard";
import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { myAccessQuery } from "@/lib/access.functions";
import { lq } from "@/lib/lms.functions";
import { learnq } from "@/lib/learning.functions";
import { studentFeedQuery } from "@/lib/student.functions";
import { StudentWorkspace } from "@/components/student/StudentWorkspace";
export const Route = createFileRoute("/_authenticated/dashboard_/learning-path")({
  beforeLoad: studentRouteGuard,
 head:()=>seoHead({title:"Learning Path",description:"Your Hatmee courses, progress, live classes and learning activity.",path:"/dashboard/learning-path",noindex:true}),
 loader:({context})=>Promise.all([context.queryClient.ensureQueryData(myAccessQuery()),context.queryClient.ensureQueryData(lq.myCourses()),context.queryClient.ensureQueryData(learnq.certificates()),context.queryClient.ensureQueryData(learnq.assignments()),context.queryClient.ensureQueryData(studentFeedQuery())]),
 component:()=> <StudentWorkspace view="learning-path" />,
});
