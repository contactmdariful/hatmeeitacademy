import {createFileRoute} from "@tanstack/react-router";
import {MentorEarnings} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/earnings")({
 head:()=>seoHead({title:"Earnings — Mentor",description:"Earnings for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/earnings",noindex:true}),
 component:MentorEarnings,
});
