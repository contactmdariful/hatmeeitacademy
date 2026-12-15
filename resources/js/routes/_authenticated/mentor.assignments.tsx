import {createFileRoute} from "@tanstack/react-router";
import {MentorAssignments} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/assignments")({
 head:()=>seoHead({title:"Assignments & Quizzes — Mentor",description:"Assignments & Quizzes for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/assignments",noindex:true}),
 component:MentorAssignments,
});
