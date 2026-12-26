import type {LessonReaderSource} from "../app/components/tos-vnext/LessonReader";
import {createPrivateLessonSourceCandidate} from "./pap2524-lesson-reader-source-candidate";
const published=new Set(["01a2aff3-3b2c-774c-b13d-e7ac99c50e93","01a2aff3-3ddf-75f6-908c-776e957cc02d","01a2aff3-4075-780a-b822-2dc2d1b93ba6","01a2aff3-4323-79d9-b879-2d1f71b443d9","01a2aff3-459d-7d1f-bd1d-bf68dd1206ff","01a2aff3-47fb-7f3d-93cc-b7446d77c353","01a2aff3-4aa1-70fc-911e-46ec9af7d616","01a2aff3-4d13-7387-b57e-1662d81f0b36","01a2aff3-4fa5-7847-89c8-b37da957fc00","01a2aff3-5236-79a1-9ac2-246e5b74a16c","01a2ab8a-9145-731b-983c-e6f983ef2538","01a2ab8a-976e-726a-acba-1f702d233ebb","01a29290-ac79-7b5c-8515-b03336b59b57","01a29290-aa48-7f99-8880-5fec047644df"]);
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
