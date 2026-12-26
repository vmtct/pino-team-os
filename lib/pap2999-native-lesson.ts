import type {LessonReaderSource} from "../app/components/tos-vnext/LessonReader";
import {createPrivateLessonSourceCandidate} from "./pap2524-lesson-reader-source-candidate";
export function nativeLessonTarget(host:string,mission:string){
 return host==="tos.staging.pinohouse.art"&&/^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(mission);
}
export const readPublishedLesson:LessonReaderSource=async(ref,signal)=>{
 if(!ref.assignmentId||!nativeLessonTarget(window.location.host,ref.missionId))return null;
 const {centerId,studentId,runningClassId,localDate,teachingContextKey,missionId}=ref;
 const source=createPrivateLessonSourceCandidate({centerId,studentId,runningClassId,localDate,teachingContextKey},
  {id:ref.assignmentId,missionId,centerId,studentId,contextKey:teachingContextKey,status:"ASSIGNED"},async(input,init)=>{
   const response=await fetch(input,init);
   if(response.status===403||response.status===401)throw new Error("LESSON_ACCESS_DENIED");
   return response;
  });
 return source(ref,signal);
};
