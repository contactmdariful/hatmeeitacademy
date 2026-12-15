import {createFileRoute} from "@tanstack/react-router";
import {MentorCourse} from "@/components/mentor/MentorViews";
import {seoHead} from "@/lib/seo";
export const Route=createFileRoute("/_authenticated/mentor/courses_/$courseId")({head:()=>seoHead({title:"Manage assigned course — Mentor",description:"Manage permitted lessons, quizzes, resources and live classes in your assigned Hatmee course.",path:"/mentor/courses",noindex:true}),component:()=>{const {courseId}=Route.useParams();return <MentorCourse courseId={courseId}/>;}});
