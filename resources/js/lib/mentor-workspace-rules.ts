import { z } from "zod";
export const mentorProfileSchema=z.object({name:z.string().trim().min(2).max(150),headline:z.string().trim().max(300),bio:z.string().trim().max(10000),expertise:z.string().trim().max(2000),photo_url:z.string().trim().url().max(500).refine(v=>/^https?:\/\//.test(v),"Use an HTTPS image link").or(z.literal(""))});
export function mentorCourseProgress(lessonIds:string[],completed:string[][]){
  if(!lessonIds.length||!completed.length)return 0;
  const ids=new Set(lessonIds);return Math.round(completed.reduce((n,row)=>n+new Set(row.filter(id=>ids.has(id))).size,0)/(ids.size*completed.length)*100);
}