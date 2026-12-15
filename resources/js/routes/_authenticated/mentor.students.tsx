import {createFileRoute} from "@tanstack/react-router";
import {MentorStudents} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/students")({
 head:()=>seoHead({title:"Students — Mentor",description:"Students for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/students",noindex:true}),
 component:MentorStudents,
});
