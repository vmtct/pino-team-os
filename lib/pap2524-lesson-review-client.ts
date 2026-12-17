"use client";
/** PAP-2524 optional QA-only runtime adapter. No cached entitlement or business write. */
import {useEffect,useState} from "react";
import type {LessonReaderSource,LessonDocument} from "../app/components/tos-vnext/LessonReader";
import type {MissionTabScope} from "./tos-mission-assignment-tab-read";
const host="tos.staging.pinohouse.art",path="/api/workforce/lesson-review";
function params(scope:MissionTabScope){return {centerId:scope.centerId,runningClassId:scope.runningClassId,localDate:scope.localDate}}
export const readLessonReviewDocument:LessonReaderSource=async(ref,signal)=>{
 const query=new URLSearchParams({mode:"document",...params(ref),studentId:ref.studentId,missionId:ref.missionId,...(ref.assignmentId?{assignmentId:ref.assignmentId}:{})});
 const response=await fetch(path+"?"+query,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
 if(response.status===403||response.status===404)return null;
 if(!response.ok)throw Error("Lesson unavailable");
 const result=await response.json() as {data?:{admitted?:boolean;document?:LessonDocument;sourceMissionName?:string}};
 const doc=result.data?.document;
 if(result.data?.admitted!==true||!doc||result.data?.sourceMissionName!==ref.name||typeof doc.title!=="string"||!doc.title.trim()||!doc.sections||typeof doc.sections!=="object")throw Error("Lesson scope mismatch");
 return doc;
};
export function useLessonReviewSource(scope:MissionTabScope,enabled:boolean):LessonReaderSource|undefined{
 const {centerId,runningClassId,localDate}=scope,key=JSON.stringify([centerId,runningClassId,localDate]);
 const [admission,setAdmission]=useState("");
 useEffect(()=>{
  setAdmission("");
  if(!enabled||window.location.hostname!==host)return;
  const controller=new AbortController(),query=new URLSearchParams({mode:"admission",centerId,runningClassId,localDate});
  void fetch(path+"?"+query,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal}).then(async r=>{
   if(!r.ok)return;const body=await r.json();if(!controller.signal.aborted&&body?.data?.admitted===true)setAdmission(key)
  }).catch(()=>{});
  return ()=>{controller.abort()};
 },[enabled,key,centerId,runningClassId,localDate]);
 return enabled&&admission===key?readLessonReviewDocument:undefined;
}
