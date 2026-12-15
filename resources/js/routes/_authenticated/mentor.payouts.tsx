import {createFileRoute} from "@tanstack/react-router";
import {MentorPayouts} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/payouts")({
 head:()=>seoHead({title:"Payouts — Mentor",description:"Payouts for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/payouts",noindex:true}),
 component:MentorPayouts,
});
