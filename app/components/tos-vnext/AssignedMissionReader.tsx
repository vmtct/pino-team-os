"use client";
import {useEffect,useState} from "react";
import {readLessonReviewDocument} from "@/lib/pap2524-lesson-review-client";
import {AppButton} from "../tos-ds";
import LessonReader,{type LessonRef} from "./LessonReader";

type Scope={centerId:string;classId:string;date:string};
const pilots=[["fixed","Nhiệm vụ chính"],["elective","Nhiệm vụ tự chọn"]] as const;
type Entry={label:string;lesson:LessonRef};

// Use authorized assignments only. The synthetic Pathway learners are unrelated.
export default function AssignedMissionReader({scope}:{scope:Scope}){
 const {centerId,classId:runningClassId,date:localDate}=scope;
 const [entries,setEntries]=useState<Entry[]>([]);
 const [open,setOpen]=useState<LessonRef|null>(null);
 const [retry,setRetry]=useState(0);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  if(window.location.origin!=="https://tos.staging.pinohouse.art")return;
  const controller=new AbortController();
  const load=async([pilot,label]:typeof pilots[number]):Promise<Entry|null>=>{
   const query=new URLSearchParams({mode:"fixture",pilot,centerId,runningClassId,localDate});
   const response=await fetch("/api/workforce/lesson-review?"+query,{
    credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal
   });
   if(response.status===403||response.status===404)return null;
   if(!response.ok)throw Error("Unavailable");
   const {data}=await response.json() as {data?:{admitted:boolean;lesson?:LessonRef}};
   const lesson=data?.lesson;
   if(!data?.admitted||!lesson?.assignmentId||!lesson.studentId||!lesson.missionId||!lesson.name?.trim()||
      lesson.centerId!==centerId||lesson.runningClassId!==runningClassId||lesson.localDate!==localDate||
      lesson.teachingContextKey!==runningClassId+":"+localDate)throw Error("Invalid assignment");
   return {label,lesson};
  };
  void Promise.all(pilots.map(load)).then(results=>{
   if(controller.signal.aborted)return;
   const rows=results.filter((r):r is Entry=>r!==null);
   if(rows.length===2&&(rows[0]!.lesson.studentId!==rows[1]!.lesson.studentId||
     rows[0]!.lesson.assignmentId===rows[1]!.lesson.assignmentId||rows[0]!.lesson.missionId===rows[1]!.lesson.missionId))throw Error("Assignment mismatch");
   setEntries(rows);
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true)});
  return ()=>controller.abort();
 },[centerId,runningClassId,localDate,retry]);
 if(failed)return <article role="alert">Chưa tải được nhiệm vụ. <AppButton onClick={()=>{setFailed(false);setRetry(n=>n+1)}}>Thử lại</AppButton></article>;
 if(!entries.length)return null;
 return <section aria-label="Nhiệm vụ đã giao">
  <h2>Nhiệm vụ đã giao</h2>
  {entries.map(({label,lesson})=><article key={lesson.assignmentId}>
   <small>{label}</small><h3>{lesson.name}</h3>
   <AppButton onClick={()=>setOpen(lesson)}>Xem giáo án</AppButton>
  </article>)}
  {open&&<LessonReader key={open.assignmentId} lesson={open} source={readLessonReviewDocument} onBack={()=>setOpen(null)}/>}
 </section>;
}
