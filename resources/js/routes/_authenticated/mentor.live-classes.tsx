import {createFileRoute} from "@tanstack/react-router";
import {MentorLive} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/live-classes")({
 head:()=>seoHead({title:"Live Classes — Mentor",description:"Live Classes for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/live-classes",noindex:true}),
 component:MentorLive,
});
