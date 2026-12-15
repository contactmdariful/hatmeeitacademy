import {createFileRoute} from "@tanstack/react-router";
import {MentorMessages} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/messages")({
 head:()=>seoHead({title:"Messages & Resources — Mentor",description:"Messages & Resources for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/messages",noindex:true}),
 component:MentorMessages,
});
