import type {LessonReaderSource} from "../app/components/tos-vnext/LessonReader";
import {createPrivateLessonSourceCandidate} from "./pap2524-lesson-reader-source-candidate";
const published=new Set(["01a2ab8a-9145-731b-983c-e6f983ef2538","01a2ab8a-976e-726a-acba-1f702d233ebb","01a29290-ac79-7b5c-8515-b03336b59b57","01a29290-aa48-7f99-8880-5fec047644df"]);
export function publishedLesson(host:string,mission:string){
 return host==="tos.staging.pinohouse.art"&&published.has(mission);
}
export const readPublishedLesson:LessonReaderSource=async(ref,signal)=>{
 if(!ref.assignmentId||!publishedLesson(window.location.host,ref.missionId))return null;
 const {centerId,studentId,runningClassId,localDate,teachingContextKey,missionId}=ref;
 const source=createPrivateLessonSourceCandidate({centerId,studentId,runningClassId,localDate,teachingContextKey},
  {id:ref.assignmentId,missionId,centerId,studentId,contextKey:teachingContextKey,status:"ASSIGNED"},async(input,init)=>{
   const response=await fetch(input,init);
   if(response.status===403||response.status===401)throw new Error("LESSON_ACCESS_DENIED");
   return response;
  });
 return source(ref,signal);
};
