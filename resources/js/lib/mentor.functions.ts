import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { earningsBalances } from "./mentor-earnings-rules";
import { mentorProfileSchema, mentorCourseProgress } from "./mentor-workspace-rules";

async function need(ctx: {supabase:any;userId:string}, key:string) {
  const {data,error}=await ctx.supabase.rpc("has_permission",{_user_id:ctx.userId,_permission:key});
  if(error||!data) throw new Error("You do not have permission for this action.");
}
async function allRows<T>(query: {range:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown}>}):Promise<T[]> {
  const rows:T[]=[];
  for(let offset=0;;offset+=1000){const {data,error}=await query.range(offset,offset+999);if(error)throw new Error("Could not load complete records.");rows.push(...(data??[]));if((data?.length??0)<1000)return rows;}
}
export const getMentorWorkspace=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const {data:type}=await context.supabase.rpc("account_access_type",{_user_id:context.userId});
  if(type!=="mentor") throw new Error("Mentor access required.");
  const {data:mentor,error}=await context.supabase.from("mentors").select("id,name,headline,bio,expertise,photo_url").eq("user_id",context.userId).maybeSingle();
  if(error) throw new Error("Could not load mentor profile.");
  if(!mentor) return {mentor:null,courses:[],earnings:[],payouts:[],account:null,balances:earningsBalances([],[])};
  const [courses,earnings,payouts,account]=await Promise.all([
    context.supabase.from("course_mentors").select("course:courses(id,title,slug,status,cover_url,delivery)").eq("mentor_id",mentor.id),
    allRows(context.supabase.from("mentor_earnings").select("id,course_id,event_type,percentage,eligible_revenue,amount,currency,eligible_at,approved_at,created_at").eq("mentor_id",mentor.id).order("created_at",{ascending:false}).order("id")),
    allRows(context.supabase.from("mentor_payouts").select("id,period_start,period_end,amount,status,paid_at,reference,approved_at").eq("mentor_id",mentor.id).order("created_at",{ascending:false}).order("id")),
    context.supabase.from("mentor_payout_accounts").select("method,account_name,account_number,bank_name,routing_number").eq("mentor_id",mentor.id).maybeSingle(),
  ]);
  if(courses.error||account.error) throw new Error("Could not load mentor records.");
  return {mentor,courses:(courses.data??[]).flatMap((r)=>r.course?[r.course]:[]),earnings,payouts,account:account.data,balances:earningsBalances(earnings,payouts)};
});
export const mentorWorkspaceQuery=()=>queryOptions({queryKey:["mentor","workspace"],queryFn:()=>getMentorWorkspace(),staleTime:0,refetchInterval:15000});

export const saveMentorProfile=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>mentorProfileSchema.parse(i)).handler(async({data,context})=>{
  const {data:type}=await context.supabase.rpc("account_access_type",{_user_id:context.userId});if(type!=="mentor")throw new Error("Mentor access required.");
  await need(context,"mentor.profile.update");
  const {data:row,error}=await context.supabase.from("mentors").update({...data,photo_url:data.photo_url||null}).eq("user_id",context.userId).select("id,name,headline,bio,expertise,photo_url").single();
  if(error)throw new Error("Could not save mentor profile.");return row;
});

export const getMentorTeaching=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const {data:type}=await context.supabase.rpc("account_access_type",{_user_id:context.userId});if(type!=="mentor")throw new Error("Mentor access required.");
  await need(context,"mentor.dashboard");
  const {data:mentor}=await context.supabase.from("mentors").select("id").eq("user_id",context.userId).maybeSingle();
  const empty={students:[],lessons:[],live:[],announcements:[],submissions:[],quizAttempts:[],courseStats:[]};if(!mentor)return empty;
  const {data:assignments,error}=await context.supabase.from("course_mentors").select("course_id").eq("mentor_id",mentor.id);if(error)throw new Error("Could not load assignments.");
  const ids=(assignments??[]).map(r=>r.course_id);if(!ids.length)return empty;
  const {data:permissions}=await context.supabase.rpc("my_permissions");const allowed=new Set((permissions??[]).map(p=>p.permission_key));
  const [lessons,live,announcements,enrollments,progress,submissions,quizAttempts]=await Promise.all([
    allRows(context.supabase.from("lessons").select("id,course_id,title,lesson_type,is_published,attachment_url").in("course_id",ids).order("id")),
    allowed.has("learning.announce")?allRows(context.supabase.from("live_sessions").select("id,course_id,title,starts_at,duration_minutes,join_url,recording_url").in("course_id",ids).order("starts_at").order("id")):[],
    allowed.has("learning.announce")?allRows(context.supabase.from("announcements").select("id,course_id,title,body,created_at").in("course_id",ids).order("created_at",{ascending:false}).order("id")):[],
    allowed.has("mentor.students.view")?allRows(context.supabase.from("enrollments").select("id,user_id,course_id,status,expires_at,created_at").in("course_id",ids).order("id")):[],
    allowed.has("mentor.students.view")?allRows(context.supabase.from("lesson_progress").select("user_id,course_id,lesson_id").in("course_id",ids).order("user_id").order("lesson_id")):[],
    allowed.has("learning.grade")?allRows(context.supabase.from("assignment_submissions").select("id,user_id,course_id,lesson_id,body,link_url,status,grade,feedback,created_at,updated_at").in("course_id",ids).order("updated_at",{ascending:false}).order("id")):[],
    allowed.has("mentor.students.view")?allRows(context.supabase.from("quiz_attempts").select("id,user_id,course_id,lesson_id,score,total,passed,created_at").in("course_id",ids).order("created_at",{ascending:false}).order("id")):[],
  ]);
  const userIds=[...new Set([...enrollments.map(e=>e.user_id),...submissions.map(s=>s.user_id)])];
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const profiles=[];for(let start=0;start<userIds.length;start+=200){const {data:rows,error:err}=await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id",userIds.slice(start,start+200));if(err)throw new Error("Could not load assigned learners.");profiles.push(...(rows??[]));}
  const now=Date.now();const active=enrollments.filter(e=>e.status==="active"&&(!e.expires_at||new Date(e.expires_at).getTime()>now));
  const courseStats=ids.map(id=>{const published=lessons.filter(l=>l.course_id===id&&l.is_published).map(l=>l.id);const learners=active.filter(e=>e.course_id===id);return {courseId:id,students:learners.length,lessons:lessons.filter(l=>l.course_id===id).length,progress:mentorCourseProgress(published,learners.map(e=>progress.filter(p=>p.course_id===id&&p.user_id===e.user_id).map(p=>p.lesson_id)))};});
  return {students:profiles.map(p=>({...p,enrollments:enrollments.filter(e=>e.user_id===p.id),active:active.some(e=>e.user_id===p.id)})),lessons,live,announcements,submissions,quizAttempts,courseStats};
});
export const mentorTeachingQuery=()=>queryOptions({queryKey:["mentor","teaching"],queryFn:()=>getMentorTeaching(),staleTime:0,refetchInterval:15000});

export const saveMentorPayoutAccount=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({method:z.enum(["bank","bkash","nagad","rocket"]),account_name:z.string().trim().min(2).max(120),account_number:z.string().trim().min(5).max(80),bank_name:z.string().trim().max(120),routing_number:z.string().trim().max(40)}).parse(i)).handler(async({data,context})=>{
  const {data:type}=await context.supabase.rpc("account_access_type",{_user_id:context.userId});
  if(type!=="mentor") throw new Error("Mentor access required.");
  const {data:mentor}=await context.supabase.from("mentors").select("id").eq("user_id",context.userId).maybeSingle();
  if(!mentor) throw new Error("Ask the Academy to link your mentor profile.");
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:row,error}=await supabaseAdmin.from("mentor_payout_accounts").upsert({...data,mentor_id:mentor.id,updated_by:context.userId}).select("method,account_name,account_number,bank_name,routing_number").single();
  if(error) throw new Error("Could not save payout details.");
  await supabaseAdmin.from("audit_logs").insert({actor_id:context.userId,action:"mentor.payout_account.update",entity_type:"mentor",entity_id:mentor.id,details:{method:data.method}});
  return row;
});

export const getCompensationAdmin=createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  await need(context,"mentors.compensation.view");
  const [terms,earnings,assignments,accounts]=await Promise.all([
    context.supabase.from("mentor_compensation_terms").select("*"),
    allRows(context.supabase.from("mentor_earnings").select("id,mentor_id,course_id,order_id,event_type,percentage,eligible_revenue,amount,currency,eligible_at,approved_at,created_at").order("created_at",{ascending:false}).order("id")),
    context.supabase.from("course_mentors").select("course_id,mentor_id"),
    context.supabase.from("mentor_payout_accounts").select("mentor_id,method,account_name,account_number,bank_name,routing_number"),
  ]);
  if(terms.error||assignments.error||accounts.error) throw new Error("Could not load compensation.");
  return {terms:terms.data??[],earnings,assignments:assignments.data??[],accounts:accounts.data??[]};
});
export const compensationQuery=()=>queryOptions({queryKey:["admin","compensation"],queryFn:()=>getCompensationAdmin()});
export const saveCompensationTerms=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({courseId:z.string().uuid(),mentorId:z.string().uuid(),percentage:z.number().min(0).max(100),holdDays:z.number().int().min(0).max(3650),settlementDays:z.number().int().min(1).max(365),enabled:z.boolean()}).parse(i)).handler(async({data,context})=>{
  await need(context,"mentors.compensation.manage");
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:row,error}=await supabaseAdmin.rpc("save_compensation_terms",{_course:data.courseId,_mentor:data.mentorId,_percentage:data.percentage,_hold:data.holdDays,_schedule:data.settlementDays,_enabled:data.enabled,_actor:context.userId});
  if(error) throw new Error(error.message); return row;
});
export const approveMentorEarnings=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({mentorId:z.string().uuid()}).parse(i)).handler(async({data,context})=>{
  await need(context,"mentors.compensation.manage");
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const {data:count,error}=await supabaseAdmin.rpc("approve_mentor_earnings",{_mentor:data.mentorId,_actor:context.userId});
  if(error) throw new Error(error.message); return {approved:count};
});