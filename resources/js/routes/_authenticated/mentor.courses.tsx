import {createFileRoute} from "@tanstack/react-router";
import {MentorCourses} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
import {z} from "zod";
export const Route=createFileRoute("/_authenticated/mentor/courses")({
 validateSearch:(input:unknown):{search?:string|undefined}=>z.object({search:z.string().max(200).optional().catch("")}).parse(input),
 head:()=>seoHead({title:"My Courses — Mentor",description:"My Courses for your assigned teaching and verified mentor records at Hatmee IT Academy.",path:"/mentor/courses",noindex:true}),
 component:MentorCourses,
});
