import {createFileRoute} from "@tanstack/react-router";
import {MentorDashboard} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/")({
 head:()=>seoHead({title:"Mentor Dashboard — Mentor",description:"Mentor Dashboard for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor",noindex:true}),
 component:MentorDashboard,
});
