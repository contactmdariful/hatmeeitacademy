import { createFileRoute, redirect, Outlet } from "@tanstack/react-router";
import { myAccessQuery } from "@/lib/access.functions";
import { dashboardPath } from "@/lib/access-rules";
import { mentorWorkspaceQuery, mentorTeachingQuery } from "@/lib/mentor.functions";
import { MentorShell } from "@/components/mentor/MentorShell";
import { seoHead } from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor")({
  beforeLoad:async({context})=>{const access=await context.queryClient.fetchQuery(myAccessQuery());if(access.accessType!=="mentor") throw redirect({to:dashboardPath(access.accessType)});},
  loader:({context})=>Promise.all([context.queryClient.ensureQueryData(mentorWorkspaceQuery()),context.queryClient.ensureQueryData(mentorTeachingQuery())]),
  head:()=>seoHead({title:"Mentor Dashboard",description:"Your assigned courses, verified earnings, manual payouts and secure payout details at Hatmee IT Academy.",path:"/mentor",noindex:true}),
  component:()=> <MentorShell><Outlet /></MentorShell>,
});