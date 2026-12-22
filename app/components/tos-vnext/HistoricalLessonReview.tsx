"use client";
/** PAP-2524: isolated historical QA assignment read, never mounts a classroom writer. */
import {useEffect,useState} from "react";
import type {TosClassroomOpeningRoute} from "@/lib/tos-vnext-pathnames";
import {tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import {readLessonReviewDocument} from "@/lib/pap2524-lesson-review-client";
import {AppButton} from "../tos-ds";
import LessonReader,{type LessonRef} from "./LessonReader";

const denied="L\u1edbp y\u00eau c\u1ea7u kh\u00f4ng thu\u1ed9c c\u01a1 s\u1edf ho\u1eb7c ng\u00e0y h\u1ecdc \u0111\u01b0\u1ee3c ph\u00e9p xem.";
type State={key:string;phase:"loading"|"denied"}|{key:string;phase:"ready";lesson:LessonRef};
export default function HistoricalLessonReview({centerId,route}:{centerId:string;route:TosClassroomOpeningRoute}){
 const {runningClassId,localDate,teachingContextKey}=route;
 const key=JSON.stringify([centerId,runningClassId,localDate,teachingContextKey]);
 const [state,setState]=useState<State>({key:"",phase:"loading"});
 const [opened,setOpened]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  setOpened("");setState({key,phase:"loading"});
  if(window.location.hostname!=="tos.staging.pinohouse.art"){setState({key,phase:"denied"});return}
  const query=new URLSearchParams({mode:"fixture",centerId,runningClassId,localDate});
  const pilot=new URLSearchParams(window.location.search).get("lessonPilot");
  if(pilot!==null)query.set("pilot",pilot);
  void fetch("/api/workforce/lesson-review?"+query,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal})
   .then(async response=>{
    if(!response.ok)throw Error("Denied");
    const result=await response.json() as {data?:{admitted?:boolean;lesson?:LessonRef}};
    const l=result.data?.lesson;
    if(result.data?.admitted!==true||!l||l.centerId!==centerId||l.runningClassId!==runningClassId||l.localDate!==localDate||l.teachingContextKey!==teachingContextKey||!l.assignmentId||!l.missionId||!l.studentId||typeof l.name!=="string"||(!pilot&&!/^(\[QA\b|QA\b)/.test(l.name)))throw Error("Scope mismatch");
    if(!controller.signal.aborted)setState({key,phase:"ready",lesson:l});
   }).catch(()=>{if(!controller.signal.aborted)setState({key,phase:"denied"})});
  return ()=>controller.abort();
 },[key,centerId,runningClassId,localDate,teachingContextKey]);
 if(state.key!==key||state.phase==="loading")return <p role="status">{"\u0110ang t\u1ea3i l\u1edbp h\u1ecdc\u2026"}</p>;
 if(state.phase!=="ready")return <p role="alert">{denied}</p>;
 return <section aria-label={"Nhi\u1ec7m v\u1ee5"}><p>{"Ng\u00e0y h\u1ecdc: "}{localDate}{" \u00b7 Ch\u1ec9 xem"}</p><h2>{"Nhi\u1ec7m v\u1ee5"}</h2><p>{state.lesson.name}</p>
  <AppButton onClick={()=>setOpened(key)}>{"Gi\u00e1o \u00e1n"}</AppButton>
  <AppButton variant="secondary" onClick={()=>window.location.assign(tosVNextScopedHref("/tos/classroom",centerId))}>{"Quay l\u1ea1i danh s\u00e1ch l\u1edbp"}</AppButton>
  {opened===key&&<LessonReader lesson={state.lesson} source={readLessonReviewDocument} onBack={()=>setOpened("")}/>}
 </section>;
}