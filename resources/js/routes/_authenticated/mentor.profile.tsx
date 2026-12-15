import {createFileRoute} from "@tanstack/react-router";
import {MentorProfile} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/profile")({
 head:()=>seoHead({title:"Mentor Profile — Mentor",description:"Mentor Profile for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/profile",noindex:true}),
 component:MentorProfile,
});
