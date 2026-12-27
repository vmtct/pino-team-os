import {useEffect,useState} from "react";
import {AppButton} from "../tos-ds";
import type {LessonReaderSource,LessonRef} from "./LessonReader";
import {plans,type PublishedPlan} from "@/lib/pap2917-journey";
import {brief} from "@/lib/pap2917-brief";
import css from "./mission-brief.module.css";

export function MissionBrief({lesson,code,source,open,note,checks}:{checks:Map<string,string[]>;lesson:LessonRef;code:string;source?:LessonReaderSource;open:()=>void;note?:string|null}){
 const [summary,set]=useState<ReturnType<typeof brief>|null>();
 const [list,update]=useState<PublishedPlan[]>([]);

 const key=JSON.stringify(lesson);
 const [checked,tick]=useState<string[]>(()=>checks.get(key)??[]);
 function toggle(t:string){
  const next=checked.includes(t)?checked.filter(x=>x!==t):[...checked,t];
  checks.set(key,next);
  tick(next);
 }
 useEffect(()=>{
  const c=new AbortController();
  const ref:LessonRef=JSON.parse(key);
  void plans(ref,c.signal).then(x=>{if(!c.signal.aborted)update(x)}).catch(()=>{});
  if(source)void source(ref,c.signal).then(x=>{if(!c.signal.aborted)set(x?brief(x):null)}).catch(()=>{if(!c.signal.aborted)set(null)});
  return ()=>c.abort();
 },[key,source]);
 const matches=list.flatMap(({plan})=>plan.stages.flatMap((stage,i)=>stage.lessons.filter(l=>l.code===code).map(l=>({plan,stage,i,l}))));
 return <article className={css.card} data-assignment-id={lesson.assignmentId} data-mission-id={lesson.missionId}>
  <header><small>{matches.map(m=>m.plan.specialty).join(" · ")||"Nhiệm vụ buổi học"}</small><strong>Đã giao</strong></header>
  <h2>{lesson.name}</h2>
  {matches.map(({plan,stage,i,l})=><div key={plan.code}>
   <strong>{plan.title}</strong>
   <p>Chặng {i+1} · {stage.name}</p><small>{stage.optional?"Tự chọn":"Chính"} · {l.sessions} buổi</small>
  </div>)}
  {note&&<p>{note}</p>}
  {summary?.goal&&<div><h3>Mục tiêu</h3><p>{summary.goal}</p></div>}
  {!!summary?.items.length&&<div><h3>Checklist nhiệm vụ</h3>
   {summary.items.map(t=><label key={t}><input type="checkbox" checked={checked.includes(t)} onChange={()=>toggle(t)}/>{t}</label>)}
   <small>Đánh dấu tạm, không thay đổi kết quả học tập.</small>
  </div>}
  {source&&summary===undefined&&<small role="status">Đang tải giáo án…</small>}
  {source?<AppButton variant="secondary" onClick={open}>Xem giáo án ›</AppButton>:<small>Chưa có giáo án khả dụng.</small>}
  <details><summary>Thông tin nhiệm vụ</summary>{code}</details>
 </article>;
}
