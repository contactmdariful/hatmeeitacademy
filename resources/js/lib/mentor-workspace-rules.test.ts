import {describe,it,expect} from "vitest";
import {mentorCourseProgress,mentorProfileSchema} from "./mentor-workspace-rules";
describe("mentor learning reports",()=>{
  it("counts only recorded completion in assigned curriculum",()=>expect(mentorCourseProgress(["a","b"],[["a","a","other"],["a","b"]])).toBe(75));
  it("never invents progress without learners",()=>expect(mentorCourseProgress(["a"],[])).toBe(0));
  it("does not accept identity or commission changes through profile editing",()=>expect(mentorProfileSchema.parse({name:"Mentor",headline:"",bio:"",expertise:"",photo_url:"",user_id:"other",percentage:100})).not.toHaveProperty("user_id"));
  it("rejects executable profile photo links",()=>expect(mentorProfileSchema.safeParse({name:"Mentor",headline:"",bio:"",expertise:"",photo_url:"javascript:alert(1)"}).success).toBe(false));
});